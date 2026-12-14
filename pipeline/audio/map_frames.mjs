#!/usr/bin/env node
/**
 * Timing Mapper (Seconds -> Remotion Frames @ 30fps).
 * Maps word-level timestamps from timestamps.json onto storyboard scenes,
 * computing exact startFrame, durationInFrames, highlight trigger frames, and SFX cue frames.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith("--")) {
      args[key.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    }
  }
  return args;
}

function normalizeWord(w) {
  return String(w || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function secToFrame(seconds, fps = 30) {
  return Math.round(Number(seconds) * fps);
}

/**
 * Locate the start second of a phrase inside the Whisper word array.
 */
function findAnchorSecond(words, anchorPhrase, minSecond = 0) {
  if (!anchorPhrase || !Array.isArray(words) || words.length === 0) {
    return null;
  }
  const tokens = anchorPhrase
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);
  if (tokens.length === 0) return null;

  for (let i = 0; i < words.length; i++) {
    if (words[i].start + 0.15 < minSecond) continue;
    let matched = true;
    for (let k = 0; k < tokens.length; k++) {
      const candidate = words[i + k] ? normalizeWord(words[i + k].word) : "";
      if (!candidate || (!candidate.includes(tokens[k]) && !tokens[k].includes(candidate))) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return words[i].start;
    }
  }
  return null;
}

export function mapTimestampsToStoryboard(timestampsData, storyboardData) {
  const fps = storyboardData.fps || timestampsData.fps || 30;
  const words = (timestampsData.words || []).map((w) => ({
    ...w,
    startFrame: secToFrame(w.start, fps),
    endFrame: Math.max(secToFrame(w.start, fps) + 1, secToFrame(w.end, fps)),
  }));

  const totalAudioFrames = Math.max(
    secToFrame(timestampsData.durationSeconds || 30, fps),
    words.length > 0 ? words[words.length - 1].endFrame + Math.round(fps * 0.75) : fps * 30
  );

  const scenes = storyboardData.scenes || [];
  if (scenes.length === 0) {
    throw new Error("Storyboard contains zero scenes.");
  }

  // Determine scene start frames from anchorPhrase, explicit startSeconds, or proportional fallback
  const rawStarts = [];
  let cursorSec = 0;

  for (let idx = 0; idx < scenes.length; idx++) {
    const scene = scenes[idx];
    if (idx === 0) {
      rawStarts.push(0);
      continue;
    }

    let resolvedSec = null;
    if (scene.anchorPhrase) {
      resolvedSec = findAnchorSecond(words, scene.anchorPhrase, cursorSec);
    }
    if (resolvedSec === null && typeof scene.startSeconds === "number") {
      resolvedSec = scene.startSeconds;
    }
    if (resolvedSec === null) {
      const fallbackStep = (timestampsData.durationSeconds || 30) / scenes.length;
      resolvedSec = Math.max(cursorSec + 1.5, idx * fallbackStep);
    }

    // Slight pre-roll (0.12s) so visual cut lands cleanly on spoken phrase
    const cleanStart = Math.max(cursorSec + 1.0, Math.max(0, resolvedSec - 0.12));
    rawStarts.push(cleanStart);
    cursorSec = cleanStart;
  }

  const mappedScenes = scenes.map((scene, idx) => {
    const startFrame = idx === 0 ? 0 : secToFrame(rawStarts[idx], fps);
    const nextStartFrame =
      idx < scenes.length - 1 ? secToFrame(rawStarts[idx + 1], fps) : totalAudioFrames;
    const durationInFrames = Math.max(fps, nextStartFrame - startFrame);
    const startSeconds = Number((startFrame / fps).toFixed(3));
    const endSeconds = Number(((startFrame + durationInFrames) / fps).toFixed(3));

    // Map optional document highlight phrases to scene-local trigger frames
    const props = { ...(scene.props || {}) };
    if (Array.isArray(props.highlights)) {
      props.highlights = props.highlights.map((h, hIdx) => {
        let triggerSec = null;
        if (h.anchorPhrase) {
          triggerSec = findAnchorSecond(words, h.anchorPhrase, startSeconds);
        }
        const localTriggerFrame =
          triggerSec !== null
            ? Math.max(10, Math.min(durationInFrames - 20, secToFrame(triggerSec, fps) - startFrame))
            : Math.min(durationInFrames - 24, 18 + hIdx * 36);
        return {
          ...h,
          triggerFrame: typeof h.triggerFrame === "number" ? h.triggerFrame : localTriggerFrame,
        };
      });
    }

    // Map SFX cues to absolute timeline frames and seconds
    const sfxCues = (scene.sfx || []).map((cue) => {
      const localOffsetFrames =
        typeof cue.offsetFrames === "number"
          ? cue.offsetFrames
          : secToFrame(cue.offsetSeconds || 0, fps);
      const absoluteFrame = Math.max(0, startFrame + localOffsetFrames);
      return {
        ...cue,
        offsetFrames: localOffsetFrames,
        absoluteFrame,
        absoluteSeconds: Number((absoluteFrame / fps).toFixed(3)),
      };
    });

    return {
      ...scene,
      startFrame,
      durationInFrames,
      startSeconds,
      endSeconds,
      props,
      sfx: sfxCues,
    };
  });

  return {
    mappedTimestamps: {
      ...timestampsData,
      fps,
      totalFrames: totalAudioFrames,
      words,
    },
    mappedStoryboard: {
      ...storyboardData,
      fps,
      width: storyboardData.width || 1920,
      height: storyboardData.height || 1080,
      totalFrames: totalAudioFrames,
      durationSeconds: Number((totalAudioFrames / fps).toFixed(3)),
      scenes: mappedScenes,
      words,
    },
  };
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.timestamps || !args.storyboard) {
    console.error("Usage: node map_frames.mjs --timestamps <timestamps.json> --storyboard <storyboard.json>");
    process.exit(1);
  }

  const tsPath = path.resolve(args.timestamps);
  const sbPath = path.resolve(args.storyboard);

  const tsData = JSON.parse(fs.readFileSync(tsPath, "utf8"));
  const sbData = JSON.parse(fs.readFileSync(sbPath, "utf8"));

  const { mappedTimestamps, mappedStoryboard } = mapTimestampsToStoryboard(tsData, sbData);

  fs.writeFileSync(tsPath, JSON.stringify(mappedTimestamps, null, 2), "utf8");
  fs.writeFileSync(sbPath, JSON.stringify(mappedStoryboard, null, 2), "utf8");

  console.log(
    `[FrameMapper] Synced ${mappedStoryboard.scenes.length} scenes across ${mappedStoryboard.totalFrames} frames (${mappedStoryboard.durationSeconds}s @ ${mappedStoryboard.fps}fps)`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}

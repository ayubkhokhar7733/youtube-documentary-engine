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
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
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

function extractHighlightToken(text) {
  // Prefer bold dollar/euro figures, percentages, large numbers (EN/ES/FR), or 4-digit years
  const match = text.match(/([€$£]?\d+(?:[.,\s]\d{3})*(?:[.,]\d+)?\s?(?:million|billion|thousand|mill[oó]n|millones|milliard|milliards|millions|mille|mil\s+millones|mil|%|€|M|B)?|\b1[7-9]\d{2}\b|\b20[0-2]\d\b)/i);
  return match ? match[0].trim() : undefined;
}

function collectArchivalPool(storyboardData, scenes) {
  const pool = new Set();
  for (const a of storyboardData.archivalAssets || []) {
    if (a?.name) pool.add(`archival/${a.name}.jpg`);
  }
  for (const s of scenes) {
    if (s.props?.imageSrc) pool.add(s.props.imageSrc);
    if (s.props?.backgroundImage) pool.add(s.props.backgroundImage);
    if (s.props?.archivalImageSrc) pool.add(s.props.archivalImageSrc);
  }
  return [...pool];
}

/**
 * Automatically splits any scene longer than maxBeatSeconds (~9s) into
 * dynamic sentence-synced visual beats (every ~6 to 9 seconds) so no single
 * screen ever stays static for a long stretch.
 */
function subdivideLongScenesToVisualBeats(mappedScenes, words, storyboardData, fps) {
  const maxBeatFrames = Math.round(9.5 * fps);
  const targetBeatFrames = Math.round(7.5 * fps);
  const minBeatFrames = Math.round(4.5 * fps);
  const archivalPool = collectArchivalPool(storyboardData, mappedScenes);
  const accentPalette = ["#f5b942", "#e05a47", "#69b7ff", "#6bc481"];
  const lang = String(storyboardData.language || "").toLowerCase();
  const labels = lang.startsWith("fr")
    ? {
        keyFigure: "DONNÉE CLÉ // ARCHIVE",
        beat: "SÉQUENCE CLÉ",
        archiveSource: "ARCHIVE HISTORIQUE // VISUEL",
        docPub: "REGISTRE HISTORIQUE // EXTRAIT",
        primarySource: "SOURCE PRIMAIRE",
        keyQuote: "CITATION CLÉ",
      }
    : lang.startsWith("es")
      ? {
          keyFigure: "DATO CLAVE // ARCHIVO",
          beat: "MOMENTO CLAVE",
          archiveSource: "ARCHIVO HISTÓRICO // VISUAL",
          docPub: "REGISTRO HISTÓRICO // EXTRACTO",
          primarySource: "FUENTE PRIMARIA",
          keyQuote: "CITA CLAVE",
        }
      : {
          keyFigure: "KEY FIGURE // ARCHIVE",
          beat: "DOCUMENTARY BEAT",
          archiveSource: "HISTORICAL ARCHIVE // VISUAL BEAT",
          docPub: "HISTORICAL RECORD // ARCHIVAL EXCERPT",
          primarySource: "PRIMARY SOURCE",
          keyQuote: "KEY QUOTE",
        };

  const expanded = [];
  let beatCounter = 0;

  for (const scene of mappedScenes) {
    if (scene.durationInFrames <= maxBeatFrames || words.length === 0) {
      expanded.push(scene);
      continue;
    }

    const sceneStart = scene.startFrame;
    const sceneEnd = scene.startFrame + scene.durationInFrames;

    // Collect spoken words inside this scene window
    const sceneWords = words.filter(
      (w) => w.startFrame >= sceneStart - 3 && w.startFrame < sceneEnd
    );

    // Build natural cut points along sentence endings or ~7.5s intervals
    const cutFrames = [sceneStart];
    let lastCut = sceneStart;

    for (let i = 0; i < sceneWords.length; i++) {
      const w = sceneWords[i];
      const elapsed = w.endFrame - lastCut;
      const endsSentence = /[.!?;:]$/.test(w.word);
      const nextWord = sceneWords[i + 1];
      const remaining = sceneEnd - w.endFrame;

      if (remaining < minBeatFrames) break;

      if ((endsSentence && elapsed >= minBeatFrames) || elapsed >= targetBeatFrames) {
        const cutFrame = nextWord ? nextWord.startFrame : w.endFrame;
        if (cutFrame - lastCut >= minBeatFrames && sceneEnd - cutFrame >= minBeatFrames) {
          cutFrames.push(cutFrame);
          lastCut = cutFrame;
        }
      }
    }
    cutFrames.push(sceneEnd);

    // If no valid split found, keep original
    if (cutFrames.length <= 2) {
      expanded.push(scene);
      continue;
    }

    for (let bIdx = 0; bIdx < cutFrames.length - 1; bIdx++) {
      const bStart = cutFrames[bIdx];
      const bEnd = cutFrames[bIdx + 1];
      const bDur = Math.max(fps, bEnd - bStart);

      // Keep the original hero visual for Beat 0
      if (bIdx === 0) {
        expanded.push({
          ...scene,
          startFrame: bStart,
          durationInFrames: bDur,
          startSeconds: Number((bStart / fps).toFixed(3)),
          endSeconds: Number((bEnd / fps).toFixed(3)),
        });
        continue;
      }

      // Extract exact spoken line for this beat
      const beatWords = sceneWords.filter(
        (w) => w.startFrame >= bStart - 2 && w.startFrame < bEnd
      );
      const spokenLine = beatWords.map((w) => w.word).join(" ").trim();
      const shortHeadline =
        spokenLine.length > 96 ? `${spokenLine.slice(0, 93).trim()}...` : spokenLine || storyboardData.title;
      const highlightToken = extractHighlightToken(spokenLine);
      const bgImg =
        archivalPool.length > 0
          ? archivalPool[(beatCounter + bIdx) % archivalPool.length]
          : undefined;
      const accent = accentPalette[(beatCounter + bIdx) % accentPalette.length];

      // Rotate cleanly across KineticBeat, KenBurns angle, and DocumentCutout quote
      const mode = bIdx % 3;
      beatCounter++;

      if (mode === 1 || !bgImg) {
        expanded.push({
          id: `${scene.id}-b${bIdx}`,
          type: "KineticBeat",
          startFrame: bStart,
          durationInFrames: bDur,
          startSeconds: Number((bStart / fps).toFixed(3)),
          endSeconds: Number((bEnd / fps).toFixed(3)),
          sfx: [
            {
              file: "typewriter_click.wav",
              offsetFrames: 2,
              absoluteFrame: bStart + 2,
              absoluteSeconds: Number(((bStart + 2) / fps).toFixed(3)),
              volume: 0.28,
            },
          ],
          props: {
            eyebrow: highlightToken ? labels.keyFigure : labels.beat,
            highlightWord: highlightToken,
            headline: shortHeadline,
            accentColor: accent,
            backgroundImage: bgImg,
            variant: bIdx % 2 === 0 ? "editorial" : "left-focus",
          },
        });
      } else if (mode === 2) {
        expanded.push({
          id: `${scene.id}-b${bIdx}`,
          type: "KenBurns",
          startFrame: bStart,
          durationInFrames: bDur,
          startSeconds: Number((bStart / fps).toFixed(3)),
          endSeconds: Number((bEnd / fps).toFixed(3)),
          sfx: [
            {
              file: "camera_shutter.wav",
              offsetFrames: 2,
              absoluteFrame: bStart + 2,
              absoluteSeconds: Number(((bStart + 2) / fps).toFixed(3)),
              volume: 0.34,
            },
          ],
          props: {
            imageSrc: bgImg,
            caption: shortHeadline,
            archiveSource: labels.archiveSource,
            year: highlightToken || "",
            startScale: 1.06 + (bIdx % 3) * 0.03,
            endScale: 1.2 + (bIdx % 2) * 0.04,
            startX: bIdx % 2 === 0 ? -20 : 20,
            endX: bIdx % 2 === 0 ? 18 : -18,
            startY: bIdx % 2 === 0 ? -10 : 10,
            endY: bIdx % 2 === 0 ? 10 : -10,
            tiltDegrees: bIdx % 2 === 0 ? 2.2 : -2.2,
          },
        });
      } else {
        expanded.push({
          id: `${scene.id}-b${bIdx}`,
          type: "DocumentCutout",
          startFrame: bStart,
          durationInFrames: bDur,
          startSeconds: Number((bStart / fps).toFixed(3)),
          endSeconds: Number((bEnd / fps).toFixed(3)),
          sfx: [
            {
              file: "paper_rustle.wav",
              offsetFrames: 2,
              absoluteFrame: bStart + 2,
              absoluteSeconds: Number(((bStart + 2) / fps).toFixed(3)),
              volume: 0.36,
            },
            {
              file: "marker_highlight.wav",
              offsetFrames: 18,
              absoluteFrame: bStart + 18,
              absoluteSeconds: Number(((bStart + 18) / fps).toFixed(3)),
              volume: 0.38,
            },
          ],
          props: {
            publication: labels.docPub,
            dateLabel: highlightToken || labels.primarySource,
            stampText: labels.keyQuote,
            headline: storyboardData.title,
            archivalImageSrc: bgImg,
            bodyLines: [spokenLine || shortHeadline],
            highlights: [{ lineIndex: 0, color: bIdx % 2 === 0 ? "yellow" : "red", triggerFrame: 18 }],
          },
        });
      }
    }
  }

  return expanded;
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

  const pacedScenes =
    storyboardData.disableAutoPacing === true
      ? mappedScenes
      : subdivideLongScenesToVisualBeats(mappedScenes, words, storyboardData, fps);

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
      scenes: pacedScenes,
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

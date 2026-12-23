#!/usr/bin/env node
/**
 * Master End-to-End Documentary Production Pipeline CLI.
 * Orchestrates:
 *   1. Procedural SFX library verification / synthesis (numpy + scipy + ffmpeg)
 *   2. Wikimedia Commons archival image download (when archivalQueries defined)
 *   3. Edge-TTS narration voiceover synthesis from script.md -> audio.wav
 *   4. faster-whisper CPU word-level timestamp alignment -> timestamps.json
 *   5. Frame timing mapper -> syncs storyboard.json scenes, highlights, and SFX cues
 *   6. FFmpeg audio mixing + sidechaincompress audio ducking -> mixed_audio.wav
 *   7. Asset staging into engine/public/
 *   8. Automated QA keyframe extraction (`npx remotion still`) + review.html
 *   9. Full 1920x1080 30fps Remotion MP4 render (`npx remotion render`) + FFmpeg final mux -> final.mp4
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { stageAssetsForProject } from "./stage_assets.mjs";
import { runQaInspection } from "./qa/inspect_frames.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ENGINE_DIR = path.join(ROOT_DIR, "engine");

function getPythonBin() {
  const venvWin = path.join(ROOT_DIR, "pipeline", ".venv", "Scripts", "python.exe");
  const venvPosix = path.join(ROOT_DIR, "pipeline", ".venv", "bin", "python");
  if (fs.existsSync(venvWin)) return venvWin;
  if (fs.existsSync(venvPosix)) return venvPosix;
  return "python";
}

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith("--")) {
      args[k.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    }
  }
  return args;
}

function runCmd(bin, cmdArgs, cwd = ROOT_DIR) {
  execFileSync(bin, cmdArgs, { cwd, stdio: "inherit" });
}

function runNpx(npxArgs, cwd = ENGINE_DIR) {
  const isWin = process.platform === "win32";
  const cmd = isWin ? "cmd.exe" : "npx";
  const finalArgs = isWin ? ["/d", "/s", "/c", "npx", ...npxArgs] : npxArgs;
  execFileSync(cmd, finalArgs, { cwd, stdio: "inherit" });
}

function scaffoldNewProjectIfNeeded(projectDir, slug, title) {
  fs.mkdirSync(projectDir, { recursive: true });
  const scriptPath = path.join(projectDir, "script.md");
  const sbPath = path.join(projectDir, "storyboard.json");

  if (!fs.existsSync(scriptPath)) {
    const defaultTitle = title || slug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
    fs.writeFileSync(
      scriptPath,
      `# ${defaultTitle}\n\nFor centuries, hidden networks of trade, engineering, and human ambition reshaped the map of the world.\n\nAcross continents and oceans, single breakthroughs in navigation and commerce linked distant civilizations into one shared story.\n\nAnd inside the surviving archival records, the blueprint of our modern era comes into sharp focus.\n`,
      "utf8"
    );
  }

  if (!fs.existsSync(sbPath)) {
    const defaultTitle = title || slug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
    const starterSb = {
      slug,
      title: defaultTitle,
      fps: 30,
      width: 1920,
      height: 1080,
      showCaptions: true,
      scenes: [
        {
          id: "intro-title",
          type: "TitleCard",
          startFrame: 0,
          durationInFrames: 180,
          sfx: [{ file: "bass_riser.wav", offsetSeconds: 0, volume: 0.45 }],
          props: {
            chapterNumber: "CHAPTER I",
            eyebrow: "DOCUMENTARY INVESTIGATION",
            title: defaultTitle,
            subtitle: "An automated programmatic investigation rendered at 1920x1080 30fps.",
          },
        },
        {
          id: "overview-map",
          type: "MapScene",
          anchorPhrase: "Across continents",
          startFrame: 180,
          durationInFrames: 240,
          sfx: [{ file: "map_whoosh.wav", offsetSeconds: 0.1, volume: 0.55 }],
          props: {
            fromCenter: [20, 30],
            toCenter: [65, 36],
            fromZoom: 1.3,
            toZoom: 2.1,
            highlightedCountries: ["China", "Iran", "Turkey", "Italy"],
            routes: [
              {
                points: [
                  [108.9, 34.3],
                  [66.9, 39.6],
                  [28.9, 41.0],
                ],
                color: "#f5b942",
              },
            ],
            pins: [
              { coordinates: [108.9, 34.3], label: "Origin Hub" },
              { coordinates: [28.9, 41.0], label: "Western Terminus" },
            ],
          },
        },
        {
          id: "archival-evidence",
          type: "DocumentCutout",
          anchorPhrase: "surviving archival records",
          startFrame: 420,
          durationInFrames: 240,
          sfx: [
            { file: "paper_rustle.wav", offsetSeconds: 0.05, volume: 0.5 },
            { file: "marker_highlight.wav", offsetSeconds: 0.8, volume: 0.55 },
          ],
          props: {
            publication: "HISTORICAL ARCHIVE // PRIMARY RECORD",
            dateLabel: "FIELD DISPATCH",
            headline: defaultTitle,
            bodyLines: [
              "Primary historical sources confirm rapid exchange across connected trade corridors.",
              "Technological and cartographic innovations accelerated cross-border integration.",
            ],
            highlights: [{ lineIndex: 0, color: "yellow" }],
          },
        },
      ],
    };
    fs.writeFileSync(sbPath, JSON.stringify(starterSb, null, 2), "utf8");
  }
}

function main() {
  const args = parseArgs(process.argv);
  const slug = args.project;
  if (!slug) {
    console.error(
      "Usage: node pipeline/produce.mjs --project <video-slug> [--title \"Episode Title\"] [--voice en-US-ChristopherNeural] [--whisper-model base]"
    );
    process.exit(1);
  }

  const py = getPythonBin();
  const projectDir = path.join(ROOT_DIR, "projects", slug);
  scaffoldNewProjectIfNeeded(projectDir, slug, args.title);

  const scriptPath = path.join(projectDir, "script.md");
  const audioWavPath = path.join(projectDir, "audio.wav");
  const timestampsPath = path.join(projectDir, "timestamps.json");
  const storyboardPath = path.join(projectDir, "storyboard.json");
  const mixedWavPath = path.join(projectDir, "mixed_audio.wav");
  const rawVideoPath = path.join(projectDir, "video_render.mp4");
  const finalMp4Path = path.join(projectDir, "final.mp4");
  const sfxDir = path.join(ROOT_DIR, "assets", "sfx");

  console.log(`\n=== [1/7] Checking Procedural SFX Library ===`);
  if (!fs.existsSync(path.join(sfxDir, "dark_drone.wav")) || args["regen-sfx"]) {
    runCmd(py, [path.join(ROOT_DIR, "pipeline", "sfx", "generate_sfx.py"), "--out-dir", sfxDir]);
  } else {
    console.log(`[SFX] Using existing procedural SFX library in ${sfxDir}`);
  }

  console.log(`\n=== [2/7] Fetching & Verifying Archival Media (Zero Blank Frames) ===`);
  const sbInitial = JSON.parse(fs.readFileSync(storyboardPath, "utf8"));
  // Fail-fast schema gate so mismatched props never crash 90 minutes into a render
  const schemaErrors = [];
  for (const scene of sbInitial.scenes || []) {
    const p = scene.props || {};
    if (scene.type === "HistoricalTimeline") {
      if (!Number.isFinite(Number(p.startYear)) || !Number.isFinite(Number(p.endYear))) {
        schemaErrors.push(`${scene.id} (HistoricalTimeline): startYear/endYear must be finite numbers`);
      }
      if (!p.eraTitle) {
        schemaErrors.push(`${scene.id} (HistoricalTimeline): missing eraTitle`);
      }
      if (!Array.isArray(p.milestones) || p.milestones.length === 0) {
        schemaErrors.push(`${scene.id} (HistoricalTimeline): milestones must be a non-empty array`);
      } else {
        for (const ms of p.milestones) {
          if (typeof ms.year !== "number" || !ms.title) {
            schemaErrors.push(`${scene.id} (HistoricalTimeline): milestone needs numeric year and title`);
          }
        }
      }
    } else if (scene.type === "DataChart") {
      if (!Array.isArray(p.data) || p.data.some((d) => typeof d.value !== "number" || !d.label)) {
        schemaErrors.push(`${scene.id} (DataChart): data[] items need label and numeric value`);
      }
    } else if (scene.type === "MapScene") {
      if (!Array.isArray(p.fromCenter) || !Array.isArray(p.toCenter)) {
        schemaErrors.push(`${scene.id} (MapScene): fromCenter/toCenter [lon, lat] required`);
      }
    } else if (scene.type === "DocumentCutout") {
      if (!Array.isArray(p.bodyLines) || !p.headline) {
        schemaErrors.push(`${scene.id} (DocumentCutout): headline and bodyLines[] required`);
      }
    }
  }
  if (schemaErrors.length > 0) {
    throw new Error(`[SchemaGate] Invalid storyboard props:\n  - ${schemaErrors.join("\n  - ")}`);
  }
  console.log(`[SchemaGate] Verified props across ${(sbInitial.scenes || []).length} storyboard scenes.`);
  const fetcherScript = path.join(ROOT_DIR, "pipeline", "archival", "fetch_wikimedia.py");
  const verifyImageOk = (filePath) => {
    if (!fs.existsSync(filePath)) return false;
    try {
      execFileSync(py, [fetcherScript, "--verify", filePath], { cwd: ROOT_DIR, stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  };

  if (Array.isArray(sbInitial.archivalAssets)) {
    for (const asset of sbInitial.archivalAssets) {
      const targetJpg = path.join(ROOT_DIR, "assets", "archival", `${asset.name}.jpg`);
      const metaPath = path.join(ROOT_DIR, "assets", "archival", `${asset.name}.meta.json`);
      let isFallbackMeta = false;
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
          isFallbackMeta = String(meta.source || "").toLowerCase() === "fallback";
        } catch {
          isFallbackMeta = false;
        }
      }
      if (isFallbackMeta || !verifyImageOk(targetJpg)) {
        if (fs.existsSync(targetJpg)) {
          fs.unlinkSync(targetJpg);
        }
        runCmd(py, [
          fetcherScript,
          "--query",
          asset.query,
          "--name",
          asset.name,
          "--limit",
          "1",
        ]);
      } else {
        console.log(`[Archival] Verified cached image: assets/archival/${asset.name}.jpg`);
      }
    }
  }

  console.log(`\n=== [3/7] Generating Narration Audio (edge-tts) ===`);
  const voice = args.voice || sbInitial.voice || "en-US-ChristopherNeural";
  const rate = args.rate || sbInitial.rate || "-4%";
  runCmd(py, [
    path.join(ROOT_DIR, "pipeline", "audio", "generate_narration.py"),
    "--script",
    scriptPath,
    "--out-wav",
    audioWavPath,
    "--voice",
    voice,
    `--rate=${rate}`,
  ]);

  console.log(`\n=== [4/7] Extracting Word-Level Timestamps (faster-whisper) ===`);
  const whisperModel = args["whisper-model"] || "base";
  runCmd(py, [
    path.join(ROOT_DIR, "pipeline", "audio", "extract_timestamps.py"),
    "--audio",
    audioWavPath,
    "--out",
    timestampsPath,
    "--model",
    whisperModel,
  ]);

  console.log(`\n=== [5/7] Mapping Timestamps to 30fps Remotion Frames ===`);
  runCmd("node", [
    path.join(ROOT_DIR, "pipeline", "audio", "map_frames.mjs"),
    "--timestamps",
    timestampsPath,
    "--storyboard",
    storyboardPath,
  ]);

  console.log(`\n=== [6/7] Mixing SFX & Sidechain Audio Ducking (FFmpeg) ===`);
  runCmd(py, [
    path.join(ROOT_DIR, "pipeline", "sfx", "mix_audio.py"),
    "--narration",
    audioWavPath,
    "--storyboard",
    storyboardPath,
    "--sfx-dir",
    sfxDir,
    "--out-wav",
    mixedWavPath,
  ]);

  // Strict Pre-Render Media Gate: block render/upload if any scene references a missing or blank image
  const sbSynced = JSON.parse(fs.readFileSync(storyboardPath, "utf8"));
  const referencedImages = new Set();
  for (const scene of sbSynced.scenes || []) {
    const p = scene.props || {};
    for (const key of ["imageSrc", "backgroundImage", "archivalImageSrc"]) {
      const val = p[key];
      if (typeof val === "string" && val.trim() && !val.startsWith("http")) {
        referencedImages.add(val.trim());
      }
    }
  }
  const missingOrBlank = [];
  for (const relPath of referencedImages) {
    const absPath = path.join(ROOT_DIR, "assets", relPath);
    if (!verifyImageOk(absPath)) {
      missingOrBlank.push(relPath);
    }
  }
  if (missingOrBlank.length > 0) {
    throw new Error(
      `[MediaGate] Refusing to render/upload. Missing or blank image(s): ${missingOrBlank.join(", ")}`
    );
  }
  console.log(`[MediaGate] Verified ${referencedImages.size} referenced image(s) are real and non-blank.`);

  // Attach staged audioSrc to storyboard so Remotion Studio also plays ducked master audio
  const { stagedAudioRel } = stageAssetsForProject(slug);
  if (stagedAudioRel) {
    sbSynced.audioSrc = stagedAudioRel;
    fs.writeFileSync(storyboardPath, JSON.stringify(sbSynced, null, 2), "utf8");
  }

  console.log(`\n=== [7/7] Running Automated QA Frame Inspector & Final 1080p30 Render ===`);
  const { propsPath } = runQaInspection(slug, { reuseBundle: false });

  console.log(`[Render] Rendering 1920x1080 30fps H.264 video via Remotion...`);
  runNpx(
    [
      "remotion",
      "render",
      "build",
      "DocumentaryEpisode",
      rawVideoPath,
      `--props=${propsPath}`,
      "--codec=h264",
      "--crf=18",
      "--muted",
      "--log=info",
    ],
    ENGINE_DIR
  );

  // Mux lossless mixed_audio.wav (sidechain-ducked narration + drone + SFX) into final.mp4
  runCmd(py, [
    path.join(ROOT_DIR, "pipeline", "sfx", "mix_audio.py"),
    "--narration",
    audioWavPath,
    "--storyboard",
    storyboardPath,
    "--sfx-dir",
    sfxDir,
    "--out-wav",
    mixedWavPath,
    "--video-in",
    rawVideoPath,
    "--final-mp4",
    finalMp4Path,
  ]);

  if (fs.existsSync(rawVideoPath)) {
    fs.unlinkSync(rawVideoPath);
  }

  const finalStat = fs.statSync(finalMp4Path);
  const mb = (finalStat.size / (1024 * 1024)).toFixed(2);
  console.log(`\n[COMPLETE] Broadcast 1080p30 episode rendered: ${finalMp4Path} (${mb} MB)`);
}

main();

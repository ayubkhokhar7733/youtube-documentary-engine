#!/usr/bin/env node
/**
 * Automated QA & Visual Frame Inspector.
 * Uses `npx remotion still` to render start, midpoint, and end keyframe PNGs
 * for every scene in storyboard.json into /projects/<slug>/qa/ and generates
 * a self-contained local review.html contact sheet.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { stageAssetsForProject } from "../stage_assets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");
const ENGINE_DIR = path.join(ROOT_DIR, "engine");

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

function runNpx(npxArgs, cwd) {
  const isWin = process.platform === "win32";
  const cmd = isWin ? "cmd.exe" : "npx";
  const finalArgs = isWin ? ["/d", "/s", "/c", "npx", ...npxArgs] : npxArgs;
  execFileSync(cmd, finalArgs, { cwd, stdio: "inherit" });
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function runQaInspection(slug, options = {}) {
  const projectDir = path.join(ROOT_DIR, "projects", slug);
  const storyboardPath = path.join(projectDir, "storyboard.json");
  if (!fs.existsSync(storyboardPath)) {
    throw new Error(`Storyboard not found: ${storyboardPath}`);
  }

  stageAssetsForProject(slug);

  const storyboard = JSON.parse(fs.readFileSync(storyboardPath, "utf8"));
  const qaDir = path.join(projectDir, "qa");
  fs.mkdirSync(qaDir, { recursive: true });

  // Write temporary props payload expected by DocumentaryEpisode ({ storyboard: ... })
  const propsPath = path.join(qaDir, "_remotion_props.json");
  fs.writeFileSync(propsPath, JSON.stringify({ storyboard }, null, 2), "utf8");

  // Build bundle once so multiple `npx remotion still` invocations run rapidly
  const bundleDir = path.join(ENGINE_DIR, "build");
  if (!options.reuseBundle || !fs.existsSync(bundleDir)) {
    console.log("[QA] Bundling Remotion project into engine/build...");
    runNpx(["remotion", "bundle", "src/index.ts", "--out-dir", "build"], ENGINE_DIR);
  }

  const totalFrames = storyboard.totalFrames || 900;
  const fps = storyboard.fps || 30;
  const records = [];

  // For high-beat long-form documentaries (e.g. 80-150 beats), sample up to 6 representative scenes evenly
  const allScenes = storyboard.scenes || [];
  const maxQaScenes = 6;
  const qaSceneIndices =
    allScenes.length <= maxQaScenes
      ? allScenes.map((_, i) => i)
      : Array.from({ length: maxQaScenes }, (_, i) =>
          Math.min(allScenes.length - 1, Math.round((i * (allScenes.length - 1)) / (maxQaScenes - 1)))
        );

  for (const sIdx of qaSceneIndices) {
    const scene = allScenes[sIdx];
    const sStart = scene.startFrame;
    const sDur = scene.durationInFrames;

    // Sample slightly inside transitions (+12 frames after start, midpoint, -14 frames before end)
    const startSample = Math.min(totalFrames - 1, sStart + Math.min(14, Math.floor(sDur * 0.15)));
    const midSample = Math.min(totalFrames - 1, sStart + Math.floor(sDur * 0.5));
    const endSample = Math.min(
      totalFrames - 1,
      Math.max(sStart, sStart + sDur - Math.min(16, Math.floor(sDur * 0.18)))
    );

    const checkpoints = [
      { tag: "start", frame: startSample },
      { tag: "mid", frame: midSample },
      { tag: "end", frame: endSample },
    ];

    for (const cp of checkpoints) {
      const pngName = `scene_${String(sIdx + 1).padStart(2, "0")}_${scene.id}_${cp.tag}_f${cp.frame}.png`;
      const pngPath = path.join(qaDir, pngName);

      console.log(`[QA] Exporting keyframe ${pngName} (frame ${cp.frame})...`);
      runNpx(
        [
          "remotion",
          "still",
          "build",
          "DocumentaryEpisode",
          pngPath,
          `--frame=${cp.frame}`,
          `--props=${propsPath}`,
          "--log=error",
        ],
        ENGINE_DIR
      );

      const stat = fs.statSync(pngPath);
      records.push({
        sceneIndex: sIdx + 1,
        sceneId: scene.id,
        sceneType: scene.type,
        checkpoint: cp.tag.toUpperCase(),
        frame: cp.frame,
        timestampSec: (cp.frame / fps).toFixed(2),
        filename: pngName,
        sizeKb: Math.round(stat.size / 1024),
      });
    }
  }

  // Generate local HTML visual inspection contact sheet
  const cardsHtml = records
    .map(
      (r) => `
      <div class="card">
        <div class="thumb-wrap">
          <img src="./${encodeURI(r.filename)}" alt="${escapeHtml(r.filename)}" loading="lazy" />
          <span class="badge badge-${r.checkpoint.toLowerCase()}">${r.checkpoint}</span>
        </div>
        <div class="meta">
          <div class="scene-title">Scene ${r.sceneIndex}: ${escapeHtml(r.sceneId)} <span class="type">${escapeHtml(r.sceneType)}</span></div>
          <div class="frame-info">Frame <strong>${r.frame}</strong> &bull; ${r.timestampSec}s &bull; ${r.sizeKb} KB &bull; 1920x1080</div>
        </div>
      </div>`
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>QA Contact Sheet - ${escapeHtml(storyboard.title || slug)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 48px;
      background: #0a0e17;
      color: #f4f1ea;
      font-family: Inter, "Segoe UI", system-ui, sans-serif;
    }
    header {
      border-bottom: 1px solid rgba(255,255,255,0.12);
      padding-bottom: 20px;
      margin-bottom: 32px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    h1 { margin: 0 0 6px 0; font-size: 28px; color: #f7f4ec; }
    .sub { font-family: monospace; color: #f5b942; font-size: 13px; letter-spacing: 0.12em; }
    .summary { font-family: monospace; font-size: 13px; color: rgba(244,241,234,0.7); text-align: right; }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 22px;
    }
    .card {
      background: #121927;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 12px 28px rgba(0,0,0,0.45);
    }
    .thumb-wrap { position: relative; aspect-ratio: 16 / 9; background: #05070b; }
    .thumb-wrap img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .badge {
      position: absolute;
      top: 10px;
      right: 10px;
      padding: 3px 9px;
      border-radius: 4px;
      font-size: 11px;
      font-family: monospace;
      font-weight: 700;
      background: rgba(8,12,20,0.88);
      border: 1px solid #f5b942;
      color: #f5b942;
    }
    .meta { padding: 12px 16px; }
    .scene-title { font-size: 15px; font-weight: 700; margin-bottom: 4px; display: flex; justify-content: space-between; }
    .type { color: #69b7ff; font-family: monospace; font-size: 12px; font-weight: 600; }
    .frame-info { font-size: 12px; color: rgba(244,241,234,0.68); font-family: monospace; }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="sub">DOCUMENTARY ENGINE // AUTOMATED QA FRAME INSPECTOR</div>
      <h1>${escapeHtml(storyboard.title || slug)}</h1>
    </div>
    <div class="summary">
      PROJECT: ${escapeHtml(slug)}<br/>
      SCENES: ${storyboard.scenes.length} &bull; KEYFRAMES: ${records.length} &bull; DURATION: ${storyboard.durationSeconds}s (${totalFrames}f @ ${fps}fps)
    </div>
  </header>
  <div class="grid">
    ${cardsHtml}
  </div>
</body>
</html>`;

  const reviewHtmlPath = path.join(qaDir, "review.html");
  fs.writeFileSync(reviewHtmlPath, html, "utf8");

  const reportJsonPath = path.join(qaDir, "qa_report.json");
  fs.writeFileSync(
    reportJsonPath,
    JSON.stringify({ slug, totalFrames, fps, keyframes: records }, null, 2),
    "utf8"
  );

  console.log(`[QA] Exported ${records.length} keyframe PNGs and contact sheet -> ${reviewHtmlPath}`);
  return { qaDir, reviewHtmlPath, keyframesCount: records.length, bundleDir, propsPath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = parseArgs(process.argv);
  if (!args.project) {
    console.error("Usage: node pipeline/qa/inspect_frames.mjs --project <video-slug>");
    process.exit(1);
  }
  runQaInspection(args.project);
}

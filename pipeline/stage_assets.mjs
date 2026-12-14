#!/usr/bin/env node
/**
 * Asset Stager for Remotion Engine.
 * Mirrors /assets/archival, /assets/sfx, /assets/maps, and project audio tracks
 * into /engine/public/ so staticFile() resolves deterministically offline.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      count++;
    }
  }
  return count;
}

export function stageAssetsForProject(slug) {
  const publicDir = path.join(ROOT_DIR, "engine", "public");
  fs.mkdirSync(publicDir, { recursive: true });

  const archivalCount = copyDirRecursive(
    path.join(ROOT_DIR, "assets", "archival"),
    path.join(publicDir, "archival")
  );
  const sfxCount = copyDirRecursive(
    path.join(ROOT_DIR, "assets", "sfx"),
    path.join(publicDir, "sfx")
  );
  const mapsCount = copyDirRecursive(
    path.join(ROOT_DIR, "assets", "maps"),
    path.join(publicDir, "maps")
  );

  let stagedAudioRel = null;
  if (slug) {
    const projectDir = path.join(ROOT_DIR, "projects", slug);
    const projectPublicDir = path.join(publicDir, "projects", slug);
    fs.mkdirSync(projectPublicDir, { recursive: true });

    const mixedWav = path.join(projectDir, "mixed_audio.wav");
    const rawWav = path.join(projectDir, "audio.wav");

    if (fs.existsSync(mixedWav)) {
      fs.copyFileSync(mixedWav, path.join(projectPublicDir, "mixed_audio.wav"));
      stagedAudioRel = `projects/${slug}/mixed_audio.wav`;
    } else if (fs.existsSync(rawWav)) {
      fs.copyFileSync(rawWav, path.join(projectPublicDir, "audio.wav"));
      stagedAudioRel = `projects/${slug}/audio.wav`;
    }
  }

  console.log(
    `[StageAssets] Synced ${archivalCount} archival file(s), ${sfxCount} SFX file(s), ${mapsCount} map file(s) -> engine/public/`
  );
  return { publicDir, stagedAudioRel };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const slugIdx = process.argv.indexOf("--project");
  const slug = slugIdx !== -1 ? process.argv[slugIdx + 1] : undefined;
  stageAssetsForProject(slug);
}

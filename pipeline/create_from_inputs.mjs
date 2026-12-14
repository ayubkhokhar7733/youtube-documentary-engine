#!/usr/bin/env node
/**
 * GitHub Actions Episode Input Builder.
 * Reads workflow_dispatch inputs from environment variables, creates
 * projects/<slug>/script.md and projects/<slug>/storyboard.json,
 * and writes slug=<slug> to GITHUB_OUTPUT.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildStoryboardFromTranscript, slugify } from "./storyboard_builder.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const title = (process.env.EPISODE_TITLE || "Untitled Documentary").trim();
const slug = slugify(process.env.EPISODE_SLUG || title);
const transcript = (process.env.EPISODE_TRANSCRIPT || "").trim();
const voice = (process.env.EPISODE_VOICE || "en-US-ChristopherNeural").trim();
const accentColor = (process.env.EPISODE_ACCENT || "#f5b942").trim();
const archivalQuery = (process.env.EPISODE_ARCHIVAL_QUERY || "").trim();

if (!transcript) {
  console.error("Error: EPISODE_TRANSCRIPT is empty.");
  process.exit(1);
}

const projectDir = path.join(ROOT_DIR, "projects", slug);
fs.mkdirSync(path.join(projectDir, "qa"), { recursive: true });

const mdContent = transcript.startsWith("#")
  ? transcript
  : `# ${title}\n\n${transcript}\n`;
fs.writeFileSync(path.join(projectDir, "script.md"), mdContent, "utf8");

const storyboard = buildStoryboardFromTranscript({
  slug,
  title,
  transcript,
  voice,
  accentColor,
  archivalQuery,
});

fs.writeFileSync(
  path.join(projectDir, "storyboard.json"),
  JSON.stringify(storyboard, null, 2),
  "utf8"
);

console.log(`[CI-Input] Prepared projects/${slug}/ (${storyboard.scenes.length} scenes)`);

if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `slug=${slug}\n`, "utf8");
}

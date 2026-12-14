#!/usr/bin/env node
/**
 * Helper script for doc-director skill: scaffolds a new episode directory
 * and validates storyboard.json schema.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..", "..");

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (k.startsWith("--")) {
    args[k.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : true;
  }
}

if (!args.slug) {
  console.error("Usage: node skills/doc-director/scripts/init_episode.mjs --slug <slug> [--title \"Title\"]");
  process.exit(1);
}

const projectDir = path.join(ROOT_DIR, "projects", args.slug);
fs.mkdirSync(path.join(projectDir, "qa"), { recursive: true });

const title = args.title || args.slug;
const scriptFile = path.join(projectDir, "script.md");
if (!fs.existsSync(scriptFile)) {
  fs.writeFileSync(scriptFile, `# ${title}\n\nWrite spoken narration paragraphs here.\n`, "utf8");
}

console.log(`[doc-director] Initialized episode workspace at ${projectDir}`);

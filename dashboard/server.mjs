#!/usr/bin/env node
/**
 * Local Documentary Studio Dashboard Server.
 * Serves the dark editorial web UI, converts pasted transcripts (from Gemini/ChatGPT)
 * into storyboard.json, runs pipeline/produce.mjs with live SSE log streaming,
 * and serves rendered MP4 videos (with byte-range scrubbing) and QA review sheets.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildStoryboardFromTranscript, slugify } from "../pipeline/storyboard_builder.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PROJECTS_DIR = path.join(ROOT_DIR, "projects");
const PORT = Number(process.env.PORT || 3847);
const HOST = process.env.HOST || "0.0.0.0";

const jobs = new Map();

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function listProjects() {
  if (!fs.existsSync(PROJECTS_DIR)) return [];
  const entries = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory());

  return entries
    .map((dir) => {
      const slug = dir.name;
      const pDir = path.join(PROJECTS_DIR, slug);
      const scriptPath = path.join(pDir, "script.md");
      const sbPath = path.join(pDir, "storyboard.json");
      const mp4Path = path.join(pDir, "final.mp4");
      const qaHtmlPath = path.join(pDir, "qa", "review.html");

      let sb = null;
      if (fs.existsSync(sbPath)) {
        try {
          sb = JSON.parse(fs.readFileSync(sbPath, "utf8"));
        } catch {
          sb = null;
        }
      }

      const hasFinalMp4 = fs.existsSync(mp4Path);
      const mp4Stat = hasFinalMp4 ? fs.statSync(mp4Path) : null;

      return {
        slug,
        title: sb?.title || slug,
        voice: sb?.voice || "en-US-ChristopherNeural",
        sceneCount: Array.isArray(sb?.scenes) ? sb.scenes.length : 0,
        durationSeconds: sb?.durationSeconds || 0,
        hasFinalMp4,
        finalSizeMb: mp4Stat ? Number((mp4Stat.size / (1024 * 1024)).toFixed(2)) : 0,
        updatedAt: mp4Stat ? mp4Stat.mtimeMs : fs.statSync(pDir).mtimeMs,
        hasQa: fs.existsSync(qaHtmlPath),
        script: fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, "utf8") : "",
        storyboard: sb,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

function serveStaticFile(req, res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".wav": "audio/wav",
    ".mp4": "video/mp4",
  };
  const contentType = mimeTypes[ext] || "application/octet-stream";
  const stat = fs.statSync(filePath);

  // HTTP Range support for smooth MP4 scrubbing in <video>
  if (ext === ".mp4" && req.headers.range) {
    const match = req.headers.range.match(/bytes=(\d+)-(\d*)/);
    if (match) {
      const start = parseInt(match[1], 10);
      const end = match[2] ? parseInt(match[2], 10) : stat.size - 1;
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunkSize,
        "Content-Type": contentType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }

  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Accept-Ranges": "bytes",
  });
  fs.createReadStream(filePath).pipe(res);
}

function startProductionJob({ slug, voice, whisperModel }) {
  const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const job = {
    id: jobId,
    slug,
    status: "running",
    logs: [],
    clients: new Set(),
    startedAt: Date.now(),
    exitCode: null,
  };
  jobs.set(jobId, job);

  const emit = (event, payload) => {
    const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of job.clients) {
      try {
        client.write(msg);
      } catch {
        job.clients.delete(client);
      }
    }
  };

  const pushLog = (line) => {
    job.logs.push(line);
    if (job.logs.length > 600) job.logs.shift();
    emit("log", { line });
  };

  const args = [
    path.join(ROOT_DIR, "pipeline", "produce.mjs"),
    "--project",
    slug,
    "--voice",
    voice || "en-US-ChristopherNeural",
    "--whisper-model",
    whisperModel || "base",
  ];

  pushLog(`[Dashboard] Launching: node pipeline/produce.mjs --project ${slug}`);
  const child = spawn(process.execPath, args, {
    cwd: ROOT_DIR,
    env: process.env,
  });

  const handleChunk = (buf) => {
    const text = buf.toString("utf8");
    for (const line of text.split(/\r?\n/)) {
      if (line.trim()) pushLog(line);
    }
  };

  child.stdout.on("data", handleChunk);
  child.stderr.on("data", handleChunk);

  child.on("close", (code) => {
    job.exitCode = code;
    job.status = code === 0 ? "done" : "error";
    pushLog(
      code === 0
        ? `[Dashboard] Production complete for "${slug}".`
        : `[Dashboard] Pipeline exited with code ${code}.`
    );
    emit("status", { status: job.status, exitCode: code, slug });
  });

  return job;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(url.pathname);

    if (req.method === "GET" && pathname === "/") {
      return serveStaticFile(req, res, path.join(__dirname, "index.html"));
    }

    if (req.method === "GET" && pathname === "/api/projects") {
      return sendJson(res, 200, { projects: listProjects() });
    }

    if (req.method === "POST" && pathname === "/api/preview-storyboard") {
      const body = await readJsonBody(req);
      const sb = buildStoryboardFromTranscript({
        slug: body.slug,
        title: body.title || "Untitled Documentary",
        transcript: body.transcript || "",
        voice: body.voice || "en-US-ChristopherNeural",
        accentColor: body.accentColor || "#f5b942",
        archivalQuery: body.archivalQuery || "",
      });
      return sendJson(res, 200, { storyboard: sb });
    }

    if (req.method === "POST" && pathname === "/api/produce") {
      const body = await readJsonBody(req);
      const title = String(body.title || "Untitled Documentary").trim();
      const slug = slugify(body.slug || title);
      const transcript = String(body.transcript || "").trim();
      const voice = body.voice || "en-US-ChristopherNeural";
      const whisperModel = body.whisperModel || "base";

      if (!transcript) {
        return sendJson(res, 400, { error: "Transcript is required." });
      }

      const projectDir = path.join(PROJECTS_DIR, slug);
      fs.mkdirSync(path.join(projectDir, "qa"), { recursive: true });

      // Save script.md
      const mdContent = transcript.startsWith("#") ? transcript : `# ${title}\n\n${transcript}\n`;
      fs.writeFileSync(path.join(projectDir, "script.md"), mdContent, "utf8");

      // Save storyboard.json (use custom pasted JSON if valid, otherwise auto-build)
      let storyboard;
      if (body.customStoryboardJson && String(body.customStoryboardJson).trim()) {
        storyboard = JSON.parse(body.customStoryboardJson);
        storyboard.slug = slug;
        storyboard.title = storyboard.title || title;
        storyboard.voice = voice;
      } else {
        storyboard = buildStoryboardFromTranscript({
          slug,
          title,
          transcript,
          voice,
          accentColor: body.accentColor || "#f5b942",
          archivalQuery: body.archivalQuery || "",
        });
      }

      fs.writeFileSync(
        path.join(projectDir, "storyboard.json"),
        JSON.stringify(storyboard, null, 2),
        "utf8"
      );

      const job = startProductionJob({ slug, voice, whisperModel });
      return sendJson(res, 200, { jobId: job.id, slug, storyboard });
    }

    if (req.method === "GET" && pathname.startsWith("/api/jobs/") && pathname.endsWith("/stream")) {
      const jobId = pathname.split("/")[3];
      const job = jobs.get(jobId);
      if (!job) {
        return sendJson(res, 404, { error: "Job not found" });
      }

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });

      for (const line of job.logs) {
        res.write(`event: log\ndata: ${JSON.stringify({ line })}\n\n`);
      }
      if (job.status !== "running") {
        res.write(
          `event: status\ndata: ${JSON.stringify({ status: job.status, exitCode: job.exitCode, slug: job.slug })}\n\n`
        );
      }

      job.clients.add(res);
      req.on("close", () => {
        job.clients.delete(res);
      });
      return;
    }

    // Serve project artifacts (final.mp4, qa/review.html, qa/*.png) safely
    if (req.method === "GET" && pathname.startsWith("/projects/")) {
      const rel = pathname.slice("/projects/".length);
      const resolved = path.resolve(PROJECTS_DIR, rel);
      if (!resolved.startsWith(PROJECTS_DIR)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      return serveStaticFile(req, res, resolved);
    }

    res.writeHead(404);
    res.end("Not Found");
  } catch (err) {
    sendJson(res, 500, { error: err?.message || "Internal server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[Dashboard] Documentary Studio running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
});

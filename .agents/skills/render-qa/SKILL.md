---
name: render-qa
description: Exports scene keyframe PNGs (start, midpoint, end) via npx remotion still, builds a local review.html visual inspection sheet, verifies zero layout clipping, and renders the final ducked 1080p30 MP4.
---

# Automated Render & Visual QA Skill (`render-qa`)

Never deliver a final MP4 without running keyframe inspection and `ffprobe` stream validation.

## 1. Extract Keyframe PNGs & `review.html`
```powershell
node pipeline/qa/inspect_frames.mjs --project <video-slug>
```
Exports 3 PNGs (`start`, `mid`, `end`) per scene into `/projects/<video-slug>/qa/` at full `1920x1080` and builds `/projects/<video-slug>/qa/review.html` plus `qa_report.json`.

### Visual QA Checklist
- Inspect exported keyframe PNGs using `read_file` to verify:
  - No text truncation, overlapping pins, or collision with bottom word-synced captions.
  - Archival images loaded cleanly without broken placeholders.
  - Map routes and pins sit inside the 16:9 viewport.

## 2. Full End-to-End Episode Render
Run the single-command production pipeline:
```powershell
node pipeline/produce.mjs --project <video-slug>
```

## 3. Post-Render Stream Verification (`ffprobe`)
Confirm resolution (`1920x1080`), frame rate (`30/1`), video codec (`h264`), audio codec (`aac`), duration, and file size:
```powershell
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,width,height,r_frame_rate -of json projects/<video-slug>/final.mp4
```

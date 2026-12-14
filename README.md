# Local-First 16:9 Documentary Video Engine

A programmatic, zero-API-cost 1920x1080 (30 FPS) documentary production engine built with React, Remotion, D3-geo, Three.js, Edge-TTS, faster-whisper, and FFmpeg.

## Architecture

- `/engine/` - Remotion v4 TypeScript + Tailwind CSS v4 rendering engine (`1920x1080`, `30fps`).
  - `src/components/maps/AnimatedMap.tsx` - Offline Natural Earth (`world-atlas`) vector maps, smooth camera pan/zoom, glowing border highlights, geodesic trade routes, and pulsing pins.
  - `src/components/archival/KenBurnsPhoto.tsx` - 3D perspective Ken Burns camera with film grain and source attribution.
  - `src/components/archival/DocumentCutout.tsx` - Torn-edge aged chronicle/newspaper cutout with paper fiber texture and voice-synced yellow/red marker sweeps.
  - `src/components/charts/DataChart.tsx` - Spring-animated bar charts, progressive SVG line graphs, and counter tickers.
  - `src/components/charts/HistoricalTimeline.tsx` - Horizontal gliding era timeline bar with milestone callouts.
  - `src/components/diagrams/TechnicalDiagram3D.tsx` - Layered SVG schematic reticle + `@remotion/three` 3D rotating mechanical diagram.
  - `src/components/typography/` - `ChapterTitleCard`, `LowerThird`, `WordSyncedCaptions`, and `CinematicOverlays`.
- `/pipeline/` - End-to-end orchestration scripts (Node.js + isolated Python `.venv`).
  - `audio/generate_narration.py` - Free neural voiceover synthesis via `edge-tts`.
  - `audio/extract_timestamps.py` - CPU-optimized `faster-whisper` word-level timestamp alignment.
  - `audio/map_frames.mjs` - Converts word timestamps into exact 30fps Remotion frame numbers (`Math.round(seconds * 30)`).
  - `archival/fetch_wikimedia.py` - Public-domain Wikimedia Commons photo downloader + attribution catalog.
  - `sfx/generate_sfx.py` - Procedural `numpy` + `scipy` + `ffmpeg` documentary sound synthesizer.
  - `sfx/mix_audio.py` - FFmpeg multi-track mixer with automatic `sidechaincompress` audio ducking.
  - `qa/inspect_frames.mjs` - Automated `npx remotion still` keyframe exporter and `review.html` contact sheet builder.
  - `produce.mjs` - Single-command end-to-end episode producer.
- `/skills/` - Antigravity specialist agent skills (`doc-director`, `remotion-motion`, `map-animator`, `audio-sync`, `render-qa`).
- `/assets/` - Offline Natural Earth TopoJSON maps, procedural WAV SFX library, and fetched archival photos.
- `/projects/<video-slug>/` - Per-episode workspace (`script.md`, `audio.wav`, `timestamps.json`, `storyboard.json`, `qa/`, `final.mp4`).

## Single-Command Episode Generation

```powershell
node pipeline/produce.mjs --project <video-slug> --title "Your Episode Title"
```

Or via npm:

```powershell
npm run produce -- --project <video-slug>
```

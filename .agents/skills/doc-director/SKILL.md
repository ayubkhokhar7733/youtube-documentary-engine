---
name: doc-director
description: Turns a raw documentary topic into a researched narration script (script.md) and a structured storyboard.json mapping every spoken paragraph to a Remotion visual component (TitleCard, MapScene, KenBurns, DocumentCutout, DataChart, HistoricalTimeline, TechnicalDiagram3D) and procedural SFX cues.
---

# Documentary Director Skill (`doc-director`)

Use this skill whenever creating a new documentary episode in `/projects/<video-slug>/`.

## Workflow

1. **Create Episode Workspace**
   Scaffold `/projects/<video-slug>/` using the helper script:
   ```powershell
   node skills/doc-director/scripts/init_episode.mjs --slug <video-slug> --title "Episode Title"
   ```

2. **Write Spoken Narration (`script.md`)**
   - Write crisp, investigative prose in the style of Vox, Johnny Harris, and Lemmino.
   - Keep paragraphs 2 to 3 sentences long (roughly 18 to 30 words per visual beat) so visuals cut every 6 to 12 seconds.
   - Do not put stage cues inside spoken sentences. `generate_narration.py` strips `#` headers and `[SFX: ...]` tags automatically.

3. **Author `storyboard.json`**
   Assign one visual component per paragraph and set `anchorPhrase` to the first 2 to 4 unique spoken words of that paragraph so `pipeline/audio/map_frames.mjs` aligns scene cuts automatically after `faster-whisper` runs.

### Available Visual Component Types
- `TitleCard`: Chapter title card with film grain, light leaks, chapter badge, and expanding accent rule.
- `MapScene`: Offline Natural Earth D3-geo vector map with smooth camera pan/zoom, glowing country highlights, geodesic dashed routes, and pulsing pins.
- `KenBurns`: Public-domain Wikimedia archival photo with 3D perspective tilt, pan/zoom, date stamp, and attribution footer.
- `DocumentCutout`: Torn-edge archival newspaper/chronicle sheet with paper fiber texture and voice-synced yellow/red marker highlights (`highlights[].anchorPhrase`).
- `DataChart`: `bar`, `line`, or `counter` quantitative visualization driven by `spring()` and `interpolate()`.
- `HistoricalTimeline`: Horizontal gliding century/year ruler with milestone callout cards.
- `TechnicalDiagram3D`: Blueprint grid + `@remotion/three` 3D rotating mechanical/spatial schematic with numbered technical callouts.

### Available Procedural SFX Files (`/assets/sfx/`)
- `bass_riser.wav` - Chapter openers and dramatic reveals
- `map_whoosh.wav` - Camera pan/zoom transitions on maps
- `paper_rustle.wav` - Document cutout entrances
- `marker_highlight.wav` - Synced to yellow/red marker sweeps
- `camera_shutter.wav` - Archival `KenBurns` photo entrances
- `typewriter_click.wav` - Lower-third tags, timestamps, and counters

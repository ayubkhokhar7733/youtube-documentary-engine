---
name: audio-sync
description: Runs local Edge-TTS voiceover generation, faster-whisper CPU word-level timestamp extraction, 30fps Remotion frame mapping, procedural SFX synthesis, and FFmpeg sidechaincompress audio ducking.
---

# Audio Sync & Sound Design Skill (`audio-sync`)

All Python scripts run inside `/pipeline/.venv` with zero paid API keys.

## CLI Commands

1. **Synthesize Procedural Documentary SFX (`/assets/sfx/`)**
   ```powershell
   .\pipeline\.venv\Scripts\python.exe pipeline/sfx/generate_sfx.py
   ```
   Generates `paper_rustle.wav`, `marker_highlight.wav`, `camera_shutter.wav`, `map_whoosh.wav`, `bass_riser.wav`, `typewriter_click.wav`, and `dark_drone.wav`.

2. **Generate Narration WAV from `script.md`**
   ```powershell
   .\pipeline\.venv\Scripts\python.exe pipeline/audio/generate_narration.py --script projects/<slug>/script.md --out-wav projects/<slug>/audio.wav --voice en-US-ChristopherNeural
   ```

3. **Extract Word-Level Timestamps (`faster-whisper`)**
   ```powershell
   .\pipeline\.venv\Scripts\python.exe pipeline/audio/extract_timestamps.py --audio projects/<slug>/audio.wav --out projects/<slug>/timestamps.json --model base
   ```

4. **Map Seconds to 30fps Remotion Frames (`frame = Math.round(seconds * 30)`)**
   ```powershell
   node pipeline/audio/map_frames.mjs --timestamps projects/<slug>/timestamps.json --storyboard projects/<slug>/storyboard.json
   ```
   Resolves `anchorPhrase` cut points, document marker `triggerFrame` values, and absolute SFX cue timestamps.

5. **Mix SFX + Automatic Sidechain Audio Ducking (`FFmpeg sidechaincompress`)**
   ```powershell
   .\pipeline\.venv\Scripts\python.exe pipeline/sfx/mix_audio.py --narration projects/<slug>/audio.wav --storyboard projects/<slug>/storyboard.json --out-wav projects/<slug>/mixed_audio.wav
   ```
   Uses `sidechaincompress` keyed by the narration voiceover so `dark_drone.wav` dips cleanly under speech and swells naturally during pauses.

#!/usr/bin/env python3
"""
Word-Level Timestamp Extractor using faster-whisper.
Runs CPU-optimized faster-whisper (int8 quantization) to extract exact word-level
and segment-level timestamps from narration WAV/MP3 files.
"""

import argparse
import json
import os
import subprocess
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import numpy as np
from faster_whisper import WhisperModel


def load_audio_16k_mono(audio_path: Path) -> np.ndarray:
    """Decode audio to 16kHz mono float32 waveform via FFmpeg, bypassing PyAV version quirks."""
    cmd = [
        "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error",
        "-i", str(audio_path),
        "-f", "f32le",
        "-ac", "1",
        "-ar", "16000",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, check=True)
    return np.frombuffer(res.stdout, dtype=np.float32).copy()


def probe_duration(audio_path: Path) -> float:
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(audio_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return round(float(res.stdout.strip()), 3)


def main():
    parser = argparse.ArgumentParser(description="Extract word-level JSON timestamps using faster-whisper.")
    parser.add_argument("--audio", required=True, help="Path to narration audio.wav or audio.mp3")
    parser.add_argument("--out", required=True, help="Output path for timestamps.json")
    parser.add_argument("--model", default="base", choices=["tiny", "base", "small"], help="Whisper model size")
    parser.add_argument("--fps", type=int, default=30, help="Target video FPS for frame mapping")
    args = parser.parse_args()

    audio_path = Path(args.audio).resolve()
    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    duration_s = probe_duration(audio_path)
    print(f"[Whisper] Loading faster-whisper '{args.model}' model (CPU int8)...")
    model = WhisperModel(args.model, device="cpu", compute_type="int8")

    print(f"[Whisper] Aligning words in {audio_path.name} ({duration_s}s)...")
    waveform_16k = load_audio_16k_mono(audio_path)
    segments_iter, info = model.transcribe(
        waveform_16k,
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
    )

    words: list[dict] = []
    segments: list[dict] = []

    for idx, seg in enumerate(segments_iter):
        seg_words: list[dict] = []
        if seg.words:
            for w in seg.words:
                clean_word = w.word.strip()
                if not clean_word:
                    continue
                start_s = round(float(w.start), 3)
                end_s = round(float(max(w.end, w.start + 0.04)), 3)
                w_entry = {
                    "word": clean_word,
                    "start": start_s,
                    "end": end_s,
                    "startFrame": round(start_s * args.fps),
                    "endFrame": max(round(start_s * args.fps) + 1, round(end_s * args.fps)),
                    "probability": round(float(w.probability), 4),
                }
                words.append(w_entry)
                seg_words.append(w_entry)

        seg_start = round(float(seg.start), 3)
        seg_end = round(float(seg.end), 3)
        segments.append(
            {
                "id": idx,
                "text": seg.text.strip(),
                "start": seg_start,
                "end": seg_end,
                "startFrame": round(seg_start * args.fps),
                "endFrame": round(seg_end * args.fps),
                "wordCount": len(seg_words),
            }
        )

    payload = {
        "fps": args.fps,
        "durationSeconds": duration_s,
        "totalFrames": max(round(duration_s * args.fps), 90),
        "language": info.language,
        "model": args.model,
        "wordCount": len(words),
        "segments": segments,
        "words": words,
    }

    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"[Whisper] Extracted {len(words)} words across {len(segments)} segments -> {out_path}")


if __name__ == "__main__":
    main()

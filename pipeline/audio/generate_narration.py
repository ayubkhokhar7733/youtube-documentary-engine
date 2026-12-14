#!/usr/bin/env python3
"""
Edge-TTS Documentary Narration Generator.
Reads a markdown script (script.md), strips non-spoken stage cues and headings,
synthesizes natural voiceover via edge-tts (zero API cost), and outputs 44.1kHz WAV + MP3.
"""

import argparse
import asyncio
import json
import re
import subprocess
from pathlib import Path
import edge_tts


def clean_script_markdown(raw_md: str) -> list[str]:
    """Extract spoken paragraphs from script.md, ignoring headings, comments, and bracketed cues."""
    text = re.sub(r"<!--[\s\S]*?-->", "", raw_md)
    paragraphs: list[str] = []
    current_lines: list[str] = []

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            if current_lines:
                paragraphs.append(" ".join(current_lines))
                current_lines = []
            continue
        if line.startswith("#") or line.startswith("---") or line.startswith(">"):
            continue
        # Remove inline stage directions such as [SFX: map_whoosh] or [VISUAL: ...]
        line = re.sub(r"\[(?:SFX|VISUAL|SCENE|CUE|NOTE)[^\]]*\]", "", line, flags=re.IGNORECASE).strip()
        # Strip markdown bold/italic formatting for clean TTS reading
        line = re.sub(r"\*\*([^*]+)\*\*", r"\1", line)
        line = re.sub(r"\*([^*]+)\*", r"\1", line)
        if line:
            current_lines.append(line)

    if current_lines:
        paragraphs.append(" ".join(current_lines))

    return paragraphs


async def synthesize_speech(
    text: str,
    mp3_path: Path,
    voice: str,
    rate: str,
    pitch: str,
) -> list[dict]:
    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
    tts_boundaries: list[dict] = []

    with open(mp3_path, "wb") as audio_file:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_file.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start_s = round(chunk["offset"] / 10_000_000.0, 3)
                dur_s = round(chunk["duration"] / 10_000_000.0, 3)
                tts_boundaries.append(
                    {
                        "word": chunk["text"],
                        "start": start_s,
                        "end": round(start_s + dur_s, 3),
                    }
                )
    return tts_boundaries


def convert_mp3_to_wav(mp3_path: Path, wav_path: Path) -> float:
    """Convert MP3 to 44.1kHz 16-bit stereo WAV with subtle broadcast warmth and tail padding."""
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(mp3_path),
        "-af", "highpass=f=70,acompressor=threshold=-18dB:ratio=2.5:attack=10:release=120,apad=pad_dur=0.6",
        "-ar", "44100",
        "-ac", "2",
        "-c:a", "pcm_s16le",
        str(wav_path),
    ]
    subprocess.run(cmd, check=True)

    probe_cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(wav_path),
    ]
    res = subprocess.run(probe_cmd, capture_output=True, text=True, check=True)
    return round(float(res.stdout.strip()), 3)


def main():
    parser = argparse.ArgumentParser(description="Generate documentary narration from script.md via edge-tts.")
    parser.add_argument("--script", required=True, help="Path to script.md")
    parser.add_argument("--out-wav", required=True, help="Output WAV file path")
    parser.add_argument("--voice", default="en-US-ChristopherNeural", help="Edge-TTS voice identifier")
    parser.add_argument("--rate", default="-4%", help="Speaking rate adjustment (e.g. -4%% for documentary pacing)")
    parser.add_argument("--pitch", default="-2Hz", help="Pitch adjustment")
    args = parser.parse_args()

    script_path = Path(args.script).resolve()
    wav_path = Path(args.out_wav).resolve()
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    mp3_path = wav_path.with_suffix(".mp3")

    raw_md = script_path.read_text(encoding="utf-8")
    paragraphs = clean_script_markdown(raw_md)
    if not paragraphs:
        raise ValueError(f"No spoken text found in {script_path}")

    full_text = "\n\n".join(paragraphs)
    print(f"[TTS] Synthesizing {len(paragraphs)} paragraph(s) ({len(full_text.split())} words) using {args.voice}...")

    boundaries = asyncio.run(
        synthesize_speech(
            text=full_text,
            mp3_path=mp3_path,
            voice=args.voice,
            rate=args.rate,
            pitch=args.pitch,
        )
    )

    duration_s = convert_mp3_to_wav(mp3_path, wav_path)
    meta_path = wav_path.parent / "narration_meta.json"
    meta_path.write_text(
        json.dumps(
            {
                "voice": args.voice,
                "rate": args.rate,
                "pitch": args.pitch,
                "durationSeconds": duration_s,
                "paragraphCount": len(paragraphs),
                "paragraphs": paragraphs,
                "ttsWordBoundaries": boundaries,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"[TTS] Saved {wav_path} ({duration_s}s)")


if __name__ == "__main__":
    main()

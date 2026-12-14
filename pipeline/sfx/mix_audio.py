#!/usr/bin/env python3
"""
FFmpeg Documentary Audio Mixer with Automatic Sidechain Audio Ducking.
Mixes narration voiceover, continuous dark ambient drone bed (looped & ducked via
FFmpeg sidechaincompress whenever the narrator speaks), and frame-accurate SFX cues
from storyboard.json into a broadcast-ready mixed_audio.wav (and optional muxed MP4).
"""

import argparse
import json
import subprocess
from pathlib import Path


def probe_duration(path: Path) -> float:
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return float(res.stdout.strip())


def build_mixed_audio(
    narration_wav: Path,
    storyboard_json: Path,
    sfx_dir: Path,
    out_wav: Path,
    drone_volume: float = 0.28,
) -> None:
    storyboard = json.loads(storyboard_json.read_text(encoding="utf-8"))
    total_dur = max(
        probe_duration(narration_wav),
        float(storyboard.get("durationSeconds", 30.0)),
    )
    drone_path = sfx_dir / "dark_drone.wav"
    if not drone_path.exists():
        raise FileNotFoundError(f"Missing ambient bed: {drone_path}. Run generate_sfx.py first.")

    # Collect valid SFX cues from storyboard scenes
    cues: list[dict] = []
    for scene in storyboard.get("scenes", []):
        for cue in scene.get("sfx", []):
            sfx_name = cue.get("file", "")
            if not sfx_name.endswith(".wav"):
                sfx_name = f"{sfx_name}.wav"
            candidate = sfx_dir / sfx_name
            if candidate.exists():
                cues.append(
                    {
                        "path": candidate,
                        "delay_ms": max(0, int(round(float(cue.get("absoluteSeconds", 0.0)) * 1000))),
                        "volume": float(cue.get("volume", 0.55)),
                    }
                )

    # Input 0: Narration WAV
    # Input 1: Looped dark_drone.wav
    # Input 2..N: Timed SFX cues
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(narration_wav),
        "-stream_loop", "-1", "-i", str(drone_path),
    ]
    for cue in cues:
        cmd.extend(["-i", str(cue["path"])])

    fade_out_start = max(0.5, total_dur - 1.5)
    filters = [
        # Split narration into [vo_main] for final mix and [vo_sc] for sidechain key
        f"[0:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05,asplit=2[vo_main][vo_sc]",
        # Trim & fade ambient drone bed, then duck via sidechaincompress keyed by [vo_sc]
        f"[1:a]atrim=0:{total_dur:.3f},asetpts=PTS-STARTPTS,"
        f"aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,"
        f"volume={drone_volume:.3f},"
        f"afade=t=in:st=0:d=1.2,afade=t=out:st={fade_out_start:.3f}:d=1.5[drone_raw]",
        "[drone_raw][vo_sc]sidechaincompress="
        "threshold=0.025:ratio=7:attack=18:release=380:makeup=1.0:knee=3[drone_ducked]",
    ]

    mix_inputs = ["[vo_main]", "[drone_ducked]"]
    for idx, cue in enumerate(cues):
        input_idx = idx + 2
        label = f"[sfx_{idx}]"
        delay = cue["delay_ms"]
        vol = cue["volume"]
        filters.append(
            f"[{input_idx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,"
            f"volume={vol:.3f},adelay={delay}|{delay}{label}"
        )
        mix_inputs.append(label)

    num_inputs = len(mix_inputs)
    # Use normalize=0 so amix does not attenuate voiceover by 1/N; apply clean limiter
    filters.append(
        f"{''.join(mix_inputs)}amix=inputs={num_inputs}:duration=first:dropout_transition=0:normalize=0,"
        f"alimiter=limit=0.96:level=false,"
        f"atrim=0:{total_dur:.3f},asetpts=PTS-STARTPTS[out_a]"
    )

    filter_complex = ";".join(filters)
    out_wav.parent.mkdir(parents=True, exist_ok=True)

    cmd.extend([
        "-filter_complex", filter_complex,
        "-map", "[out_a]",
        "-ar", "44100",
        "-ac", "2",
        "-c:a", "pcm_s16le",
        str(out_wav),
    ])
    subprocess.run(cmd, check=True)
    print(f"[AudioMix] Created ducked master track ({len(cues)} SFX cues + sidechain drone) -> {out_wav}")


def mux_video_and_audio(video_mp4: Path, mixed_wav: Path, final_mp4: Path) -> None:
    final_mp4.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(video_mp4),
        "-i", str(mixed_wav),
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-c:v", "copy",
        "-c:a", "aac",
        "-b:a", "192k",
        "-movflags", "+faststart",
        "-shortest",
        str(final_mp4),
    ]
    subprocess.run(cmd, check=True)
    print(f"[AudioMix] Muxed final broadcast MP4 -> {final_mp4}")


def main():
    parser = argparse.ArgumentParser(description="Mix narration, sidechain-ducked drone, and SFX cues.")
    parser.add_argument("--narration", required=True, help="Path to narration audio.wav")
    parser.add_argument("--storyboard", required=True, help="Path to storyboard.json")
    parser.add_argument(
        "--sfx-dir",
        default=str(Path(__file__).resolve().parents[2] / "assets" / "sfx"),
        help="Directory containing procedural SFX WAVs",
    )
    parser.add_argument("--out-wav", required=True, help="Output path for mixed_audio.wav")
    parser.add_argument("--video-in", help="Optional rendered video MP4 to mux with mixed_audio.wav")
    parser.add_argument("--final-mp4", help="Optional output final.mp4 path when --video-in is provided")
    args = parser.parse_args()

    narration_wav = Path(args.narration).resolve()
    storyboard_json = Path(args.storyboard).resolve()
    sfx_dir = Path(args.sfx_dir).resolve()
    out_wav = Path(args.out_wav).resolve()

    build_mixed_audio(narration_wav, storyboard_json, sfx_dir, out_wav)

    if args.video_in and args.final_mp4:
        mux_video_and_audio(Path(args.video_in).resolve(), out_wav, Path(args.final_mp4).resolve())


if __name__ == "__main__":
    main()

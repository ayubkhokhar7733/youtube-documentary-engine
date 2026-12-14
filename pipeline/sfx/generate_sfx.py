#!/usr/bin/env python3
"""
Procedural Documentary SFX Synthesizer.
Generates broadcast-ready stereo WAV sound effects locally using numpy, scipy, and ffmpeg.
Zero external API keys or paid libraries required.
"""

import argparse
import json
import os
import subprocess
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

SAMPLE_RATE = 44100


def normalize_stereo(left: np.ndarray, right: np.ndarray, peak_db: float = -3.0) -> np.ndarray:
    stereo = np.column_stack([left, right]).astype(np.float64)
    max_val = np.max(np.abs(stereo))
    if max_val > 1e-8:
        target = 10.0 ** (peak_db / 20.0)
        stereo = stereo * (target / max_val)
    stereo = np.clip(stereo, -1.0, 1.0)
    return (stereo * 32767.0).astype(np.int16)


def butter_filter(data: np.ndarray, cutoff, btype: str, order: int = 4) -> np.ndarray:
    nyq = 0.5 * SAMPLE_RATE
    if isinstance(cutoff, (list, tuple)):
        norm_cutoff = [max(20.0, min(c, nyq - 100.0)) / nyq for c in cutoff]
    else:
        norm_cutoff = max(20.0, min(cutoff, nyq - 100.0)) / nyq
    sos = signal.butter(order, norm_cutoff, btype=btype, output="sos")
    return signal.sosfilt(sos, data)


def envelope(n_samples: int, attack_s: float, release_s: float) -> np.ndarray:
    env = np.ones(n_samples, dtype=np.float64)
    att = min(int(attack_s * SAMPLE_RATE), n_samples // 2)
    rel = min(int(release_s * SAMPLE_RATE), n_samples // 2)
    if att > 0:
        env[:att] = np.linspace(0.0, 1.0, att) ** 1.5
    if rel > 0:
        env[-rel:] = np.linspace(1.0, 0.0, rel) ** 1.8
    return env


def gen_paper_rustle(rng: np.random.Generator) -> np.ndarray:
    duration = 0.85
    n = int(duration * SAMPLE_RATE)
    t = np.linspace(0, duration, n, endpoint=False)

    raw_l = rng.standard_normal(n)
    raw_r = rng.standard_normal(n)

    crinkle_l = butter_filter(raw_l, [650, 6800], "bandpass", order=3)
    crinkle_r = butter_filter(raw_r, [700, 6500], "bandpass", order=3)
    body = butter_filter((raw_l + raw_r) * 0.5, [180, 900], "bandpass", order=2)

    # Multi-grain amplitude bursts simulating paper creasing
    bursts = (
        0.55 * np.exp(-((t - 0.14) / 0.08) ** 2)
        + 0.95 * np.exp(-((t - 0.34) / 0.14) ** 2)
        + 0.45 * np.exp(-((t - 0.60) / 0.11) ** 2)
    )
    micro_texture = 0.65 + 0.35 * np.sin(2 * np.pi * 29.0 * t + np.sin(2 * np.pi * 7.0 * t) * 2.5)
    amp = bursts * micro_texture * envelope(n, 0.03, 0.18)

    left = (crinkle_l * 0.75 + body * 0.35) * amp
    right = (crinkle_r * 0.75 + body * 0.35) * amp
    return normalize_stereo(left, right, peak_db=-6.0)


def gen_marker_highlight(rng: np.random.Generator) -> np.ndarray:
    duration = 0.90
    n = int(duration * SAMPLE_RATE)
    t = np.linspace(0, duration, n, endpoint=False)

    noise_l = rng.standard_normal(n)
    noise_r = rng.standard_normal(n)

    felt_l = butter_filter(noise_l, [1300, 4800], "bandpass", order=4)
    felt_r = butter_filter(noise_r, [1400, 5000], "bandpass", order=4)
    squeak = np.sin(2 * np.pi * (2350 + 180 * np.sin(2 * np.pi * 9 * t)) * t) * 0.05

    # Smooth stroke envelope with natural hand speed acceleration/deceleration
    stroke_speed = np.sin(np.pi * (t / duration)) ** 0.7
    stick_slip = 0.8 + 0.2 * np.sin(2 * np.pi * 43 * t + 1.5 * np.sin(2 * np.pi * 6 * t))
    env = stroke_speed * stick_slip * envelope(n, 0.04, 0.12)

    # Subtle left-to-right stereo pan as highlighter sweeps across text
    pan = np.linspace(0.3, 0.7, n)
    left = (felt_l + squeak) * env * (1.0 - pan * 0.5)
    right = (felt_r + squeak) * env * (0.5 + pan * 0.5)
    return normalize_stereo(left, right, peak_db=-7.5)


def gen_camera_shutter(rng: np.random.Generator) -> np.ndarray:
    duration = 0.38
    n = int(duration * SAMPLE_RATE)
    t = np.linspace(0, duration, n, endpoint=False)

    def transient(offset: float, decay: float, freq_low: float, freq_high: float, gain: float):
        mask = t >= offset
        dt = np.zeros_like(t)
        dt[mask] = t[mask] - offset
        burst_env = np.zeros_like(t)
        burst_env[mask] = np.exp(-dt[mask] / decay)
        n_sig = butter_filter(rng.standard_normal(n), [freq_low, freq_high], "bandpass", order=3)
        click = np.sin(2 * np.pi * (freq_low * 1.4) * dt) * np.exp(-dt / (decay * 0.4))
        return (n_sig * 0.8 + click * 0.4) * burst_env * gain

    # Mirror up -> shutter curtain open -> curtain close -> mirror return
    sig_l = (
        transient(0.010, 0.014, 900, 7500, 1.0)
        + transient(0.048, 0.011, 1600, 9500, 0.75)
        + transient(0.095, 0.018, 450, 4200, 0.85)
    )
    sig_r = (
        transient(0.011, 0.014, 950, 7200, 0.98)
        + transient(0.049, 0.011, 1500, 9200, 0.77)
        + transient(0.096, 0.019, 430, 4100, 0.84)
    )
    return normalize_stereo(sig_l, sig_r, peak_db=-4.0)


def gen_map_whoosh(rng: np.random.Generator) -> np.ndarray:
    duration = 0.95
    n = int(duration * SAMPLE_RATE)
    t = np.linspace(0, duration, n, endpoint=False)

    # Time-varying swept filter via overlapping frequency bands
    raw_l = rng.standard_normal(n)
    raw_r = rng.standard_normal(n)

    low_band_l = butter_filter(raw_l, [80, 380], "bandpass", order=3)
    mid_band_l = butter_filter(raw_l, [350, 1600], "bandpass", order=3)
    high_band_l = butter_filter(raw_l, [1400, 4800], "bandpass", order=3)

    low_band_r = butter_filter(raw_r, [80, 380], "bandpass", order=3)
    mid_band_r = butter_filter(raw_r, [350, 1600], "bandpass", order=3)
    high_band_r = butter_filter(raw_r, [1400, 4800], "bandpass", order=3)

    low_w = np.exp(-((t - 0.36) / 0.24) ** 2)
    mid_w = np.exp(-((t - 0.42) / 0.16) ** 2)
    high_w = np.exp(-((t - 0.45) / 0.10) ** 2) * 0.55

    # Sub-bass cinematic movement thump
    freq_curve = 115.0 * np.exp(-t * 1.9) + 38.0
    phase = 2 * np.pi * np.cumsum(freq_curve) / SAMPLE_RATE
    sub = np.sin(phase) * np.exp(-((t - 0.40) / 0.20) ** 2) * 0.55

    pan = np.linspace(0.2, 0.8, n)
    left = ((low_band_l * low_w + mid_band_l * mid_w + high_band_l * high_w) * (1.1 - pan * 0.5) + sub)
    right = ((low_band_r * low_w + mid_band_r * mid_w + high_band_r * high_w) * (0.6 + pan * 0.5) + sub)

    env = envelope(n, 0.08, 0.22)
    return normalize_stereo(left * env, right * env, peak_db=-5.0)


def gen_bass_riser(rng: np.random.Generator) -> np.ndarray:
    duration = 2.5
    n = int(duration * SAMPLE_RATE)
    t = np.linspace(0, duration, n, endpoint=False)
    prog = (t / duration) ** 2.1

    f1 = 42.0 + 78.0 * prog
    f2 = f1 * 1.503  # Fifth interval with slight detune
    f3 = f1 * 2.01

    p1 = 2 * np.pi * np.cumsum(f1) / SAMPLE_RATE
    p2 = 2 * np.pi * np.cumsum(f2) / SAMPLE_RATE
    p3 = 2 * np.pi * np.cumsum(f3) / SAMPLE_RATE

    pulse = 0.78 + 0.22 * np.sin(2 * np.pi * (3.0 + 9.0 * prog) * t)
    tonal_l = (np.sin(p1) * 0.75 + np.tanh(np.sin(p2) * 1.6) * 0.32 + np.sin(p3 + 0.3) * 0.18) * pulse
    tonal_r = (np.sin(p1) * 0.75 + np.tanh(np.sin(p2 + 0.4) * 1.6) * 0.32 + np.sin(p3) * 0.18) * pulse

    shimmer_l = butter_filter(rng.standard_normal(n), [900, 4200], "bandpass", order=3) * (prog ** 1.6) * 0.25
    shimmer_r = butter_filter(rng.standard_normal(n), [950, 4400], "bandpass", order=3) * (prog ** 1.6) * 0.25

    rise_env = (t / duration) ** 1.7 * envelope(n, 0.15, 0.12)
    return normalize_stereo((tonal_l + shimmer_l) * rise_env, (tonal_r + shimmer_r) * rise_env, peak_db=-4.5)


def gen_typewriter_click(rng: np.random.Generator) -> np.ndarray:
    duration = 0.12
    n = int(duration * SAMPLE_RATE)
    t = np.linspace(0, duration, n, endpoint=False)

    strike = (
        np.sin(2 * np.pi * 2450 * t) * np.exp(-t / 0.004) * 0.65
        + np.sin(2 * np.pi * 5180 * t) * np.exp(-t / 0.0025) * 0.45
        + np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.015) * 0.55
    )
    mech_noise_l = butter_filter(rng.standard_normal(n), [1200, 8000], "bandpass", order=3) * np.exp(-t / 0.006) * 0.6
    mech_noise_r = butter_filter(rng.standard_normal(n), [1250, 8200], "bandpass", order=3) * np.exp(-t / 0.006) * 0.6

    return normalize_stereo(strike + mech_noise_l, strike + mech_noise_r, peak_db=-5.0)


def gen_dark_drone(rng: np.random.Generator, duration: float = 45.0) -> np.ndarray:
    """
    Cinematic dark documentary drone bed (D minor tonal center: D1, A1, D2, F2, A2).
    Smooth fade-in/out and slow harmonic breathing in the style of Lemmino / Vox scores.
    """
    n = int(duration * SAMPLE_RATE)
    t = np.linspace(0, duration, n, endpoint=False)

    # Exact frequencies that complete integer cycles over duration where helpful
    d1 = 36.708
    a1 = 55.000
    d2 = 73.416
    f2 = 87.307
    a2 = 110.000
    e3 = 164.814  # Subtle 9th tension overtone

    lfo1 = 0.5 + 0.5 * np.sin(2 * np.pi * 0.07 * t)
    lfo2 = 0.5 + 0.5 * np.sin(2 * np.pi * 0.11 * t + 1.3)
    lfo3 = 0.5 + 0.5 * np.sin(2 * np.pi * 0.05 * t + 2.4)

    sub = np.sin(2 * np.pi * d1 * t) * 0.52 + np.sin(2 * np.pi * a1 * t) * 0.28

    # Warm analog-style detuned pad voices
    pad_l = (
        np.tanh(np.sin(2 * np.pi * (d2 * 0.998) * t) * 1.4) * (0.24 + 0.08 * lfo1)
        + np.sin(2 * np.pi * (f2 * 1.002) * t + 0.4) * (0.12 * lfo2)
        + np.sin(2 * np.pi * (a2 * 0.999) * t + 1.1) * (0.14 + 0.06 * lfo3)
        + np.sin(2 * np.pi * (e3 * 0.997) * t + 0.7) * (0.05 * lfo1 * lfo3)
    )
    pad_r = (
        np.tanh(np.sin(2 * np.pi * (d2 * 1.002) * t + 0.3) * 1.4) * (0.24 + 0.08 * lfo2)
        + np.sin(2 * np.pi * (f2 * 0.998) * t + 0.9) * (0.12 * lfo1)
        + np.sin(2 * np.pi * (a2 * 1.001) * t + 0.2) * (0.14 + 0.06 * lfo3)
        + np.sin(2 * np.pi * (e3 * 1.003) * t + 1.6) * (0.05 * lfo2 * lfo3)
    )

    # Velvet dark atmospheric air floor
    air_l = butter_filter(rng.standard_normal(n), [90, 620], "bandpass", order=3) * (0.04 + 0.025 * lfo3)
    air_r = butter_filter(rng.standard_normal(n), [95, 640], "bandpass", order=3) * (0.04 + 0.025 * lfo1)

    left = butter_filter(sub + pad_l + air_l, 950, "lowpass", order=3)
    right = butter_filter(sub + pad_r + air_r, 950, "lowpass", order=3)

    env = envelope(n, 2.0, 2.5)
    return normalize_stereo(left * env, right * env, peak_db=-9.0)


def polish_with_ffmpeg(wav_path: Path) -> None:
    """Run a clean high-pass at 28Hz via FFmpeg to remove DC offset and rumble."""
    tmp_path = wav_path.with_suffix(".tmp.wav")
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_path),
        "-af", "highpass=f=28,alimiter=limit=0.95",
        "-ar", str(SAMPLE_RATE),
        "-ac", "2",
        str(tmp_path),
    ]
    subprocess.run(cmd, check=True)
    os.replace(tmp_path, wav_path)


def main():
    parser = argparse.ArgumentParser(description="Generate procedural documentary SFX library.")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parents[2] / "assets" / "sfx"),
        help="Output directory for generated WAV files.",
    )
    parser.add_argument("--drone-duration", type=float, default=48.0, help="Duration of dark_drone.wav in seconds.")
    args = parser.parse_args()

    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed=2026)

    generators = {
        "paper_rustle.wav": lambda: gen_paper_rustle(rng),
        "marker_highlight.wav": lambda: gen_marker_highlight(rng),
        "camera_shutter.wav": lambda: gen_camera_shutter(rng),
        "map_whoosh.wav": lambda: gen_map_whoosh(rng),
        "bass_riser.wav": lambda: gen_bass_riser(rng),
        "typewriter_click.wav": lambda: gen_typewriter_click(rng),
        "dark_drone.wav": lambda: gen_dark_drone(rng, duration=args.drone_duration),
    }

    manifest = {}
    for filename, fn in generators.items():
        target = out_dir / filename
        samples = fn()
        wavfile.write(str(target), SAMPLE_RATE, samples)
        polish_with_ffmpeg(target)
        dur = round(len(samples) / SAMPLE_RATE, 3)
        manifest[filename] = {
            "path": str(target),
            "durationSeconds": dur,
            "sampleRate": SAMPLE_RATE,
            "channels": 2,
        }
        print(f"[SFX] Generated {filename} ({dur}s)")

    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[SFX] Manifest saved to {manifest_path}")


if __name__ == "__main__":
    main()

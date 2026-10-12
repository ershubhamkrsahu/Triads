#!/usr/bin/env python3
"""Synthesizes Triad's two joyful garden loops into public/audio/*.mp3.

Pure standard library DSP (no numpy). Run with:
    python3 scripts/generate-audio.py
Requires ffmpeg (or lame) on PATH for MP3 encoding.
"""
from __future__ import annotations

import array
import math
import os
import random
import subprocess
import tempfile
import wave

SR = 44100
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "audio")


def midi(note: float) -> float:
    return 440.0 * (2.0 ** ((note - 69) / 12.0))


def add_tone(buf, start, dur, freq, amp, kind="sine", attack=0.012, release=0.12, pan=0.0):
    """Mix a simple synthesized tone into a mono float buffer."""
    n0 = int(start * SR)
    n = int(dur * SR)
    if n <= 0 or n0 >= len(buf):
        return
    n = min(n, len(buf) - n0)
    a = max(1, int(attack * SR))
    r = max(1, int(release * SR))
    two_pi = 2.0 * math.pi
    phase = 0.0
    for i in range(n):
        t = i / SR
        if i < a:
            env = i / a
        elif i > n - r:
            env = max(0.0, (n - i) / r)
        else:
            env = 1.0
        # gentle exponential decay for plucked sounds
        decay = math.exp(-t * (2.2 if kind != "pad" else 0.35))
        ph = two_pi * freq * t
        if kind == "sine":
            s = math.sin(ph) + 0.28 * math.sin(2 * ph) * decay
        elif kind == "marimba":
            s = math.sin(ph) + 0.42 * math.sin(3.98 * ph) * math.exp(-t * 11.0)
            env *= math.exp(-t * 3.6)
        elif kind == "glock":
            s = math.sin(ph) + 0.5 * math.sin(2.76 * ph) * math.exp(-t * 9.0) + 0.2 * math.sin(5.4 * ph) * math.exp(-t * 16.0)
            env *= math.exp(-t * 2.4)
        elif kind == "pluck":
            s = math.sin(ph) + 0.35 * math.sin(2 * ph) + 0.18 * math.sin(3 * ph) * decay
            env *= math.exp(-t * 4.4)
        elif kind == "bass":
            s = math.sin(ph) + 0.25 * math.sin(2 * ph)
            env *= math.exp(-t * 1.6)
            env *= 0.7 + 0.3 * math.sin(two_pi * 0.5 * t)
        elif kind == "pad":
            s = math.sin(ph) + 0.3 * math.sin(ph * 1.006) + 0.18 * math.sin(2 * ph)
            env *= 0.75
        elif kind == "whistle":
            s = math.sin(ph + 0.15 * math.sin(two_pi * 5.5 * t)) + 0.16 * math.sin(2 * ph)
        else:
            s = math.sin(ph)
        buf[n0 + i] += s * amp * env * decay


def add_drum(buf, start, kind="kick", amp=0.5):
    n0 = int(start * SR)
    if n0 >= len(buf):
        return
    if kind == "kick":
        n = int(0.22 * SR)
        n = min(n, len(buf) - n0)
        for i in range(n):
            t = i / SR
            f = 92.0 * math.exp(-t * 16.0) + 46.0
            env = math.exp(-t * 15.0)
            buf[n0 + i] += math.sin(2 * math.pi * f * t) * amp * env
    elif kind == "snap":
        n = int(0.09 * SR)
        n = min(n, len(buf) - n0)
        rnd = random.Random(int(start * 1000) + 7)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 55.0)
            buf[n0 + i] += (rnd.random() * 2 - 1) * amp * env
    elif kind == "shaker":
        n = int(0.055 * SR)
        n = min(n, len(buf) - n0)
        rnd = random.Random(int(start * 1000) + 11)
        for i in range(n):
            t = i / SR
            env = math.sin(math.pi * i / n) * 0.6
            buf[n0 + i] += (rnd.random() * 2 - 1) * amp * env


def add_chord(buf, start, dur, notes, amp, kind="pluck"):
    for idx, note in enumerate(notes):
        add_tone(buf, start + idx * 0.012, dur, midi(note), amp, kind=kind, release=0.25)
        # slightly detuned octave shimmer for width
        add_tone(buf, start + idx * 0.012 + 0.01, dur, midi(note + 12), amp * 0.22, kind=kind, release=0.22)


def soft_clip(samples, peak=0.88):
    out = array.array("h")
    limit = peak
    for x in samples:
        y = math.tanh(x * 1.15)
        if y > limit:
            y = limit
        elif y < -limit:
            y = -limit
        out.append(int(y * 32767))
    return out


def write_wav(path, samples):
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(samples.tobytes())


def render_track(bpm, bars, progression, melody, melody_b, drums_style, seed):
    random.seed(seed)
    beat = 60.0 / bpm
    bar = beat * 4
    total = bars * bar
    n = int(total * SR) + 1
    buf = [0.0] * n

    # Pad + chords + bass
    for b in range(bars):
        chord = progression[b % len(progression)]
        t0 = b * bar
        # warm pad
        for note in chord:
            add_tone(buf, t0, bar * 0.98, midi(note - 12), 0.045, kind="pad", attack=0.35, release=0.5)
        # rhythmic chord stabs on offbeats (bouncy)
        for off, amp in ((0.0, 0.11), (beat * 1.5, 0.085), (beat * 2.5, 0.075)):
            add_chord(buf, t0 + off, beat * 1.2, chord, amp, kind="marimba")
        # bass root on beats 1 and 3 with walking fifth
        root = chord[0] - 24
        add_tone(buf, t0, beat * 1.4, midi(root), 0.24, kind="bass", attack=0.01, release=0.2)
        add_tone(buf, t0 + beat * 2, beat * 1.2, midi(root + 7), 0.18, kind="bass", attack=0.01, release=0.2)
        if b % 2 == 1:
            add_tone(buf, t0 + beat * 3, beat * 0.9, midi(root + 12), 0.13, kind="bass", attack=0.01, release=0.18)

        # Drums
        if drums_style == "bouncy":
            add_drum(buf, t0, "kick", 0.34)
            add_drum(buf, t0 + beat * 2, "kick", 0.3)
            add_drum(buf, t0 + beat * 1, "snap", 0.14)
            add_drum(buf, t0 + beat * 3, "snap", 0.16)
            for e in range(8):
                add_drum(buf, t0 + e * beat * 0.5, "shaker", 0.055 if e % 2 == 0 else 0.08)
        else:
            add_drum(buf, t0, "kick", 0.3)
            add_drum(buf, t0 + beat * 1.5, "kick", 0.22)
            add_drum(buf, t0 + beat * 2.5, "kick", 0.2)
            add_drum(buf, t0 + beat * 1, "snap", 0.12)
            add_drum(buf, t0 + beat * 3, "snap", 0.12)
            for e in range(16):
                add_drum(buf, t0 + e * beat * 0.25, "shaker", 0.04 if e % 2 else 0.065)

    # Melody (lead + glock doubling)
    for section, phrase in ((0, melody), (8, melody_b or melody), (16, melody), (24, melody_b or melody)):
        if section >= bars:
            break
        for step, (offset_beats, note, length_beats, kind) in enumerate(phrase):
            bar_idx = section + int(offset_beats // 4)
            if bar_idx >= bars:
                continue
            start = bar_idx * bar + (offset_beats % 4) * beat
            dur = length_beats * beat
            if kind == "glock":
                add_tone(buf, start, dur, midi(note), 0.18, kind="glock", attack=0.004, release=0.2)
            elif kind == "whistle":
                add_tone(buf, start, dur, midi(note), 0.22, kind="whistle", attack=0.025, release=0.16)
            else:
                add_tone(buf, start, dur, midi(note), 0.23, kind="marimba", attack=0.005, release=0.18)
                add_tone(buf, start, dur, midi(note + 12), 0.07, kind="glock", attack=0.004, release=0.12)

        # sparkling arpeggio fill at the end of the 8-bar section
        if section + 8 <= bars:
            fill_start = (section + 7) * bar + beat * 3
            arp = [progression[(section + 7) % len(progression)][i % 3] + 24 for i in range(4)]
            for i, note in enumerate(arp):
                add_tone(buf, fill_start + i * beat * 0.25, beat * 0.5, midi(note), 0.09, kind="glock", attack=0.003, release=0.1)

    # Normalize & soft clip
    peak_in = max(1e-6, max(abs(x) for x in buf))
    gain = 0.62 / peak_in
    buf = [x * gain for x in buf]
    samples = soft_clip(buf, 0.86)

    # Micro fade at loop edges
    fade = int(0.02 * SR)
    for i in range(fade):
        g = i / fade
        samples[i] = int(samples[i] * g)
        samples[-1 - i] = int(samples[-1 - i] * g)
    return samples


def encode(samples, name):
    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, name)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav_path = tmp.name
    try:
        write_wav(wav_path, samples)
        ffmpeg = ["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-codec:a", "libmp3lame", "-b:a", "128k", out_path]
        try:
            subprocess.run(ffmpeg, check=True)
        except Exception:
            subprocess.run(["lame", "--quiet", "-b", "128", wav_path, out_path], check=True)
        print(f"Wrote {out_path} ({os.path.getsize(out_path) // 1024} KB, {len(samples) / SR:.1f}s)")
    finally:
        if os.path.exists(wav_path):
            os.unlink(wav_path)


# --- Track 1: Garden Bloom — Upbeat (C major, 122 BPM) -----------------------
# C  G  Am F  |  C  G  F  G
PROG1 = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62], [53, 57, 60], [55, 59, 62]]
MEL1 = [
    # bar 0
    (0, 76, 1, "marimba"), (1, 79, 0.5, "marimba"), (1.5, 84, 1, "glock"), (2.5, 81, 0.5, "marimba"), (3, 79, 1, "marimba"),
    # bar 1
    (4, 74, 1, "marimba"), (5, 79, 0.5, "marimba"), (5.5, 83, 1, "glock"), (6.5, 79, 0.5, "marimba"), (7, 76, 1, "marimba"),
    # bar 2
    (8, 72, 0.5, "marimba"), (8.5, 76, 0.5, "marimba"), (9, 81, 1, "glock"), (10, 79, 0.5, "marimba"), (10.5, 76, 0.5, "marimba"), (11, 72, 1, "marimba"),
    # bar 3
    (12, 77, 1, "marimba"), (13, 81, 0.5, "marimba"), (13.5, 84, 1, "glock"), (14.5, 81, 0.5, "marimba"), (15, 77, 1, "marimba"),
    # bar 4
    (16, 79, 0.5, "marimba"), (16.5, 84, 0.5, "marimba"), (17, 88, 1, "glock"), (18, 86, 0.5, "marimba"), (18.5, 84, 0.5, "marimba"), (19, 79, 1, "marimba"),
    # bar 5
    (20, 83, 1, "marimba"), (21, 86, 0.5, "marimba"), (21.5, 79, 1, "glock"), (22.5, 74, 0.5, "marimba"), (23, 79, 1, "marimba"),
    # bar 6
    (24, 81, 0.5, "marimba"), (24.5, 84, 0.5, "marimba"), (25, 77, 1, "marimba"), (26, 81, 1, "glock"), (27, 84, 0.5, "marimba"), (27.5, 81, 0.5, "marimba"),
    # bar 7
    (28, 79, 1, "marimba"), (29, 83, 0.5, "marimba"), (29.5, 86, 0.5, "marimba"), (30, 83, 1, "glock"), (31, 79, 1, "marimba"),
]
MEL1B = [
    (0, 84, 0.5, "glock"), (0.5, 79, 0.5, "marimba"), (1, 76, 1, "marimba"), (2, 79, 0.5, "marimba"), (2.5, 84, 0.5, "glock"), (3, 88, 1, "glock"),
    (4, 86, 1, "marimba"), (5, 83, 0.5, "marimba"), (5.5, 79, 0.5, "glock"), (6, 83, 1, "marimba"), (7, 86, 1, "glock"),
    (8, 81, 0.5, "marimba"), (8.5, 84, 0.5, "glock"), (9, 88, 1, "glock"), (10, 84, 0.5, "marimba"), (10.5, 81, 0.5, "marimba"), (11, 76, 1, "marimba"),
    (12, 77, 0.5, "marimba"), (12.5, 81, 0.5, "glock"), (13, 84, 1, "glock"), (14, 81, 0.5, "marimba"), (14.5, 77, 0.5, "marimba"), (15, 72, 1, "marimba"),
    (16, 88, 0.5, "glock"), (16.5, 84, 0.5, "marimba"), (17, 79, 1, "marimba"), (18, 84, 0.5, "glock"), (18.5, 88, 0.5, "glock"), (19, 91, 1, "glock"),
    (20, 86, 1, "marimba"), (21, 83, 0.5, "glock"), (21.5, 86, 0.5, "glock"), (22, 79, 1, "marimba"), (23, 83, 1, "marimba"),
    (24, 84, 0.5, "marimba"), (24.5, 81, 0.5, "marimba"), (25, 77, 1, "glock"), (26, 81, 0.5, "marimba"), (26.5, 84, 0.5, "glock"), (27, 89, 1, "glock"),
    (28, 86, 0.5, "marimba"), (28.5, 83, 0.5, "marimba"), (29, 79, 1, "marimba"), (30, 83, 1, "glock"), (31, 91, 1, "glock"),
]

# --- Track 2: Sunny Hop — Joyful (G major, 132 BPM) --------------------------
# G  D  Em C  |  G  D  C  D
PROG2 = [[55, 59, 62], [50, 54, 57], [52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57], [48, 52, 55], [50, 54, 57]]
MEL2 = [
    (0, 74, 0.5, "whistle"), (0.5, 79, 0.5, "whistle"), (1, 83, 1, "whistle"), (2, 81, 0.5, "pluck"), (2.5, 79, 0.5, "pluck"), (3, 74, 1, "whistle"),
    (4, 78, 0.5, "whistle"), (4.5, 81, 0.5, "whistle"), (5, 86, 1, "glock"), (6, 81, 0.5, "whistle"), (6.5, 78, 0.5, "pluck"), (7, 74, 1, "whistle"),
    (8, 76, 0.5, "whistle"), (8.5, 79, 0.5, "whistle"), (9, 83, 1, "whistle"), (10, 79, 0.5, "pluck"), (10.5, 76, 0.5, "pluck"), (11, 71, 1, "whistle"),
    (12, 72, 0.5, "whistle"), (12.5, 76, 0.5, "whistle"), (13, 79, 1, "glock"), (14, 76, 0.5, "pluck"), (14.5, 72, 0.5, "pluck"), (15, 76, 1, "whistle"),
    (16, 79, 0.5, "whistle"), (16.5, 83, 0.5, "whistle"), (17, 86, 1, "whistle"), (18, 83, 0.5, "pluck"), (18.5, 86, 0.5, "glock"), (19, 91, 1, "glock"),
    (20, 90, 0.5, "whistle"), (20.5, 86, 0.5, "whistle"), (21, 81, 1, "whistle"), (22, 78, 0.5, "pluck"), (22.5, 81, 0.5, "glock"), (23, 86, 1, "glock"),
    (24, 84, 0.5, "whistle"), (24.5, 79, 0.5, "whistle"), (25, 76, 1, "whistle"), (26, 79, 0.5, "pluck"), (26.5, 84, 0.5, "whistle"), (27, 88, 1, "glock"),
    (28, 86, 0.5, "whistle"), (28.5, 81, 0.5, "pluck"), (29, 78, 1, "whistle"), (30, 81, 0.5, "pluck"), (30.5, 86, 0.5, "glock"), (31, 90, 1, "glock"),
]
MEL2B = [
    (0, 83, 0.5, "glock"), (0.5, 79, 0.5, "whistle"), (1, 74, 1, "whistle"), (2, 79, 0.5, "pluck"), (2.5, 83, 0.5, "glock"), (3, 86, 1, "glock"),
    (4, 81, 0.5, "whistle"), (4.5, 86, 0.5, "glock"), (5, 90, 1, "glock"), (6, 86, 0.5, "pluck"), (6.5, 81, 0.5, "pluck"), (7, 78, 1, "whistle"),
    (8, 79, 0.5, "whistle"), (8.5, 83, 0.5, "whistle"), (9, 88, 1, "glock"), (10, 83, 0.5, "pluck"), (10.5, 79, 0.5, "whistle"), (11, 76, 1, "whistle"),
    (12, 84, 0.5, "whistle"), (12.5, 88, 0.5, "glock"), (13, 91, 1, "glock"), (14, 88, 0.5, "pluck"), (14.5, 84, 0.5, "pluck"), (15, 79, 1, "whistle"),
    (16, 91, 0.5, "glock"), (16.5, 86, 0.5, "glock"), (17, 83, 1, "whistle"), (18, 86, 0.5, "pluck"), (18.5, 91, 0.5, "glock"), (19, 95, 1, "glock"),
    (20, 93, 0.5, "whistle"), (20.5, 90, 0.5, "glock"), (21, 86, 1, "whistle"), (22, 81, 0.5, "pluck"), (22.5, 86, 0.5, "whistle"), (23, 90, 1, "glock"),
    (24, 88, 0.5, "whistle"), (24.5, 84, 0.5, "pluck"), (25, 79, 1, "whistle"), (26, 84, 0.5, "pluck"), (26.5, 88, 0.5, "glock"), (27, 96, 1, "glock"),
    (28, 90, 0.5, "whistle"), (28.5, 86, 0.5, "pluck"), (29, 81, 1, "pluck"), (30, 86, 0.5, "glock"), (30.5, 90, 0.5, "glock"), (31, 98, 1, "glock"),
]


def main():
    t1 = render_track(122, 32, PROG1, MEL1, MEL1B, "bouncy", seed=11)
    encode(t1, "joyful-garden-1.mp3")
    t2 = render_track(132, 32, PROG2, MEL2, MEL2B, "peppy", seed=23)
    encode(t2, "joyful-garden-2.mp3")


if __name__ == "__main__":
    main()

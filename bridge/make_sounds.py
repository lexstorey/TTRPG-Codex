"""Make the bridge's two short tones (written here, no outside audio).

    python bridge/make_sounds.py      -> bridge/sounds/online.wav, offline.wav

online: two soft notes rising (C5 then G5); offline: the same falling. Sine with a
little triangle, quick attack, gentle fade; 22,050 Hz mono, 16-bit, about half a second.
"""
import math
import struct
import wave
from pathlib import Path

RATE = 22050


def note(freq: float, start: float, length: float, out: list) -> None:
    for i in range(int(length * RATE)):
        t = i / RATE
        env = min(1.0, t / 0.012) * math.exp(-t * 6.5)
        tri = 2 / math.pi * math.asin(math.sin(2 * math.pi * freq * t))
        v = (0.8 * math.sin(2 * math.pi * freq * t) + 0.2 * tri) * env * 0.32
        j = int(start * RATE) + i
        while len(out) <= j:
            out.append(0.0)
        out[j] += v


def write(path: Path, notes) -> None:
    out: list = []
    for f, s, l in notes:
        note(f, s, l, out)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v)) * 32767)) for v in out))


if __name__ == "__main__":
    d = Path(__file__).parent / "sounds"
    d.mkdir(exist_ok=True)
    write(d / "online.wav", [(523.25, 0, 0.45), (783.99, 0.14, 0.5)])
    write(d / "offline.wav", [(783.99, 0, 0.45), (523.25, 0.14, 0.5)])
    print("made", *(p.name for p in sorted(d.glob("*.wav"))))

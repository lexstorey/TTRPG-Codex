"""Make the bridge's own program picture, so it can't be mistaken for Codex+'s book.

    python bridge/make_icon.py      -> bridge/sparkle.ico (16 to 256 px)

The tray's brass sparkle (sparkle_picture, without its status dot) on a dark rounded
tile. Drawn at 1024 px and scaled down, so the small sizes stay smooth. The exe, the
installer and the Start menu entry use it.
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

BIG = 1024
SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]


def picture(size: int = BIG) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    k = size / 64
    d.rounded_rectangle((1 * k, 1 * k, 63 * k, 63 * k), radius=14 * k, fill=(42, 30, 22), outline=(193, 138, 42), width=int(2 * k))
    cx, cy, outer, inner = 29 * k, 34 * k, 22 * k, 6 * k
    pts = []
    for i in range(8):
        r = outer if i % 2 == 0 else inner
        a = math.pi / 2 - i * math.pi / 4
        pts.append((cx + r * math.cos(a), cy - r * math.sin(a)))
    d.polygon(pts, fill=(232, 192, 105))
    w = int(3.6 * k)
    d.line([(49 * k, 9 * k), (49 * k, 21 * k)], fill=(232, 192, 105), width=w)
    d.line([(43 * k, 15 * k), (55 * k, 15 * k)], fill=(232, 192, 105), width=w)
    return img


def main() -> None:
    big = picture()
    out = Path(__file__).with_name("sparkle.ico")
    big.resize((256, 256), Image.LANCZOS).save(out, sizes=[(s, s) for s in SIZES])
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()

"""The two figures the word map can form -> public/data/figure-*.png

prof:      the professor's portrait, background removed (flood fill of the pale,
           unsaturated backdrop from the border), upscaled to 256 px.
doraemon:  the Doraemon reference image, cut out the same way (the pale ground
           shadow under him is removed with the backdrop). If no reference is given,
           falls back to a simple geometric drawing.

The alpha channel is the mask the words fill; the RGB is the colour each letter
samples. Usage: python tools/shapes.py <portrait.png> [<doraemon.png>]
"""
from __future__ import annotations

import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data"
S = 256


def portrait(src: Path, sat_max: int = 28) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    a = np.array(im).astype(np.int32)
    h, w, _ = a.shape
    rgb = a[..., :3]
    lum = rgb.mean(-1)
    sat = rgb.max(-1) - rgb.min(-1)
    bgish = ((lum > 170) & (sat < sat_max)) | (a[..., 3] < 40)
    bg = np.zeros((h, w), bool)
    q = deque([(y, x) for y in range(h) for x in (0, w - 1)] + [(y, x) for x in range(w) for y in (0, h - 1)])
    while q:
        y, x = q.popleft()
        if not (0 <= y < h and 0 <= x < w) or bg[y, x] or not bgish[y, x]:
            continue
        bg[y, x] = True
        q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    rgbim = Image.fromarray(rgb.astype(np.uint8))
    # square canvas, figure centred, a little headroom
    side = max(h, w)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    fig = rgbim.convert("RGBA")
    fig.putalpha(alpha)
    canvas.paste(fig, ((side - w) // 2, (side - h) // 2))
    out = canvas.resize((S, S), Image.LANCZOS)
    return enhance(out) if sat_max <= 28 else out


def enhance(im: Image.Image) -> Image.Image:
    """Typographic portraits live on light and shadow: stretch the tones inside the figure to the
    full range and sharpen, so eyes, glasses and mouth survive being drawn in letters."""
    a = np.array(im).astype(np.float32)
    inside = a[..., 3] > 128
    lum = a[..., :3].mean(-1)
    lo, hi = np.percentile(lum[inside], [2, 98])
    a[..., :3] = np.clip((a[..., :3] - lo) * (255.0 / max(1.0, hi - lo)), 0, 255)
    rgb = Image.fromarray(a[..., :3].astype(np.uint8)).filter(ImageFilter.UnsharpMask(radius=3, percent=90, threshold=2))
    out = rgb.convert("RGBA")
    out.putalpha(im.getchannel("A"))
    return out


def doraemon() -> Image.Image:
    k = 4  # supersample
    n = S * k
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    E = lambda cx, cy, rx, ry, **kw: d.ellipse([(cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k], **kw)
    blue, white, red, black, gold = (22, 152, 224), (248, 250, 252), (226, 42, 46), (20, 24, 32), (250, 200, 40)
    # body hint + collar
    E(128, 238, 78, 40, fill=blue)
    d.rounded_rectangle([60 * k, 196 * k, 196 * k, 212 * k], radius=8 * k, fill=red)
    E(128, 220, 13, 13, fill=gold)
    d.line([115 * k, 216 * k, 141 * k, 216 * k], fill=(150, 110, 20), width=2 * k)
    E(128, 226, 3, 3, fill=(90, 60, 10))
    # head
    E(128, 112, 96, 90, fill=blue)
    E(128, 128, 78, 70, fill=white)
    # eyes
    E(110, 62, 19, 24, fill=white, outline=black, width=2 * k)
    E(146, 62, 19, 24, fill=white, outline=black, width=2 * k)
    E(116, 68, 6, 8, fill=black)
    E(140, 68, 6, 8, fill=black)
    E(117, 66, 2, 2, fill=white)
    E(141, 66, 2, 2, fill=white)
    # nose
    E(128, 90, 11, 11, fill=red, outline=black, width=2 * k)
    E(124, 86, 3, 3, fill=(255, 190, 190))
    # nose line + smile
    d.line([128 * k, 101 * k, 128 * k, 160 * k], fill=black, width=2 * k)
    d.arc([70 * k, 92 * k, 186 * k, 172 * k], start=20, end=160, fill=black, width=3 * k)
    # whiskers
    for y0, y1 in ((112, 104), (124, 124), (136, 144)):
        d.line([94 * k, y0 * k, 56 * k, y1 * k], fill=black, width=2 * k)
        d.line([162 * k, y0 * k, 200 * k, y1 * k], fill=black, width=2 * k)
    return im.resize((S, S), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 1:
        portrait(Path(sys.argv[1])).save(OUT / "figure-prof.png", optimize=True)
    dora = portrait(Path(sys.argv[2]), sat_max=60) if len(sys.argv) > 2 else doraemon()
    dora.save(OUT / "figure-doraemon.png", optimize=True)
    for f in ("figure-prof.png", "figure-doraemon.png"):
        p = OUT / f
        print(f, Image.open(p).size, f"{p.stat().st_size / 1e3:.0f} KB")


if __name__ == "__main__":
    main()

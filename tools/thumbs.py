"""Page previews for the exam cards: renders chosen pages of a PDF to small WebP images.

    python tools/thumbs.py <out_dir> <file.pdf>[:pages] ...      e.g.  exams/Final_A.pdf:1,2

Pages are 1-based and default to 1,2. Each page is written as <out_dir>/<stem>-p<N>.webp, 360 px
wide (the cards show them at about 180 px, so this is sharp on 2x screens). Prints the paths.
The course builder imports render() for a self-built site.
"""
from __future__ import annotations

import sys
from pathlib import Path

WIDTH = 360


def render(pdf: Path, out_dir: Path, pages=(1, 2)) -> list[Path]:
    import pymupdf
    from PIL import Image

    out_dir.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(pdf)
    out = []
    for n in pages:
        if not 1 <= n <= doc.page_count:
            continue
        page = doc[n - 1]
        zoom = WIDTH / page.rect.width
        pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        dest = out_dir / f"{pdf.stem}-p{n}.webp"
        im.save(dest, "WEBP", quality=78, method=6)  # pixels only: no PDF metadata or links carried over
        out.append(dest)
    return out


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    out_dir = Path(sys.argv[1])
    for arg in sys.argv[2:]:
        path, _, spec = arg.partition(":")
        if len(path) == 1 and spec:  # a Windows drive letter, not a page list
            path, _, spec = arg[2:].partition(":")
            path = arg[:2] + path
        pages = tuple(int(x) for x in spec.split(",")) if spec else (1, 2)
        for p in render(Path(path), out_dir, pages):
            print(p.as_posix())


if __name__ == "__main__":
    main()

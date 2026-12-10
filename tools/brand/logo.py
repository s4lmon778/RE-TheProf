"""The RE-TheProf mark: a light bulb inside a clockwise loop arrow (the loop is the pipeline's
practise -> re-generate cycle). Writes the SVG sources; tools/brand/icons.mjs rasterises them.

    python tools/brand/logo.py
"""
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
C = (626.0, 628.0)  # loop centre, in the original artwork's pixel frame
R = 372.0           # loop radius (stroke centre line)


def pt(deg, r=R):
    a = math.radians(deg)
    return C[0] + r * math.cos(a), C[1] + r * math.sin(a)


def mark(ring, bars, gold=("#f2d675", "#c99a33", "#a97b1f"), ring_w=58, bulb_w=34, media=False):
    # loop: clockwise from just past the arrow's tip round to its base, leaving a small gap
    start, end = -27.0, 360 - 66.0
    x0, y0 = pt(start)
    x1, y1 = pt(end)
    loop = f"M{x0:.1f},{y0:.1f} A{R},{R} 0 1 1 {x1:.1f},{y1:.1f}"
    # arrowhead: barbs across the line at `end`, the tip further round the circle so it points
    # clockwise; the base is notched slightly, as in the artwork
    tip = pt(end + 31, R + 8)
    nx, ny = math.cos(math.radians(end)), math.sin(math.radians(end))
    b1 = (x1 + nx * ring_w * 1.3, y1 + ny * ring_w * 1.3)
    b2 = (x1 - nx * ring_w * 1.45, y1 - ny * ring_w * 1.45)
    nt = pt(end + 7)
    head = f"M{b1[0]:.1f},{b1[1]:.1f} L{tip[0]:.1f},{tip[1]:.1f} L{b2[0]:.1f},{b2[1]:.1f} Q{nt[0]:.1f},{nt[1]:.1f} {b1[0]:.1f},{b1[1]:.1f}Z"
    bulb = "M565,774 C561,722 541,692 515,660 A144,144 0 1 1 735,660 C709,692 689,722 685,774"
    style = ""
    if media:  # browser tabs in dark mode: the navy loop would vanish, so it turns ivory there
        style = f"<style>.ring{{fill:none;stroke:{ring}}}.arrow,.bars{{fill:{ring}}}@media (prefers-color-scheme:dark){{.ring{{stroke:#e9ecf2}}.arrow,.bars{{fill:#e9ecf2}}}}</style>"
    rs = "" if media else f' stroke="{ring}" fill="none"'
    af = "" if media else f' fill="{ring}"'
    bf = "" if media else f' fill="{bars}"'
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="210 212 832 832">{style}
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{gold[0]}"/><stop offset=".55" stop-color="{gold[1]}"/><stop offset="1" stop-color="{gold[2]}"/></linearGradient></defs>
<path class="ring" d="{loop}"{rs} stroke-width="{ring_w}" stroke-linecap="butt"/>
<path class="arrow" d="{head}"{af}/>
<path d="{bulb}" fill="none" stroke="url(#g)" stroke-width="{bulb_w}" stroke-linecap="butt"/>
<g class="bars"{bf}><rect x="546" y="792" width="160" height="34" rx="17"/><rect x="571" y="842" width="110" height="30" rx="15"/></g>
</svg>
"""


def main():
    out = ROOT / "public"
    navy = "#14223b"
    (out / "logo.svg").write_text(mark(navy, navy), encoding="utf-8")                  # on light pages
    (out / "logo-light.svg").write_text(mark("#e9ecf2", "#e9ecf2"), encoding="utf-8")  # on dark pages
    # the tab icon: heavier strokes so it still reads at 16 px, and it follows the browser's theme
    (out / "favicon.svg").write_text(mark(navy, navy, ring_w=78, bulb_w=50, media=True), encoding="utf-8")
    (ROOT / "tools" / "brand" / "icon-src.svg").write_text(mark(navy, navy, ring_w=70, bulb_w=44), encoding="utf-8")
    print("wrote public/logo.svg, public/logo-light.svg, public/favicon.svg, tools/brand/icon-src.svg")


if __name__ == "__main__":
    main()

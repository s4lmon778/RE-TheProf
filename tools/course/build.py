"""Build the site data for any course: my-course/ -> .course-build/public/course-data/

One deterministic command turns a folder of course materials into everything the course page
(course/index.html) needs: the materials themselves, a search index, a concept word map, an
optional figure for the word map, the practice exams and the page copy. No judgment calls are
left to the agent running it, so any agent (or a person) gets the same site from the same inputs.

    python tools/course/build.py [--config my-course/course.json] [--check]

Inputs (paths in course.json are relative to the folder that holds it):
    materials/<kind folder>/...   PDF, HTML, Markdown, TXT, IPYNB. The subfolder name sets the
                                  search filter: lectures, assignments, pages, readings, notes.
    figure (optional)             any image; the word map takes its shape and colours. Without it
                                  the word map is a plain scatter cloud.
    vocab (optional)              hand-picked concepts (same format as tools/vocab.txt). Without it
                                  concepts are extracted automatically.
    exams / solutions (optional)  practice exam PDFs to show at the bottom of the page.
"""
from __future__ import annotations

import argparse
import html
import json
import math
import re
import shutil
import sys
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# staged apart from public/ (the RE-TheProf site's own files), so your page gets only your course
OUT = ROOT / ".course-build" / "public" / "course-data"
WEB = "course-data/"  # URL prefix of OUT, relative to the site base
MAX_CHUNK = 1800
SUPPORTED = {".pdf", ".html", ".htm", ".md", ".markdown", ".txt", ".ipynb"}
KIND_OF_FOLDER = {
    "lectures": "lecture", "lecture": "lecture", "slides": "lecture",
    "assignments": "assignment", "assignment": "assignment", "homework": "assignment", "hw": "assignment",
    "projects": "assignment", "labs": "assignment",
    "pages": "course-page", "site": "course-page", "web": "course-page", "syllabus": "course-page",
    "readings": "reading", "reading": "reading", "papers": "reading",
    "notes": "notes",
}

STOP = set("""
a an the and or of to in on for with by from as at is are was were be been being this that these those it its it's
we you they he she i me my our your their them us not no yes do does did done can could should would will may might
must shall if then else when where which who whom what why how than there here also just only very more most much many
some any all each every both few other such same own so too into over under about after before above below between
through during out up down off again further once while because until against among per via vs etc e g i e ie eg
one two three four five six seven eight nine ten first second third new old use used using uses get gets got make makes
made let lets see seen look like need needs needed take takes way ways thing things lot lots example examples
today lecture lectures slide slides question questions answer answers course class week quiz pm am http https www com
org edu html pdf png jpg image figure source sources credit credits recap note notes key idea ideas basic basics simple
simply typically usually often always never actually really well good bad better best right left part parts set sets
case cases point points time times number numbers amount kind kinds type types word words call called calls approx
around within without across along given give gives go goes going want wants page pages section sections chapter
following follow follows shown show shows assume assumed suppose note true false yes okay ok hello thanks thank
""".split())


# ------------------------------------------------------------------ config
def load_config(path: Path) -> dict:
    if not path.exists():
        sys.exit(
            f"No config at {path}.\n"
            "Start from the example:  cp -r examples/sample-course my-course   (then edit my-course/course.json)"
        )
    cfg = json.loads(path.read_text(encoding="utf-8"))
    cfg["_dir"] = path.parent
    cfg.setdefault("materials", "materials")
    cfg.setdefault("max_concepts", 200)
    return cfg


def rel(cfg: dict, p: str | None) -> Path | None:
    return (cfg["_dir"] / p).resolve() if p else None


# ------------------------------------------------------------------ text extraction
def clean(t: str) -> str:
    t = t.replace(" ", " ").replace("�", "")
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n\s*\n+", "\n", t)
    return t.strip()


def first_line(t: str) -> str:
    for line in t.splitlines():
        line = line.strip(" #*-•\t")
        if len(line) > 3 and not re.fullmatch(r"[\d\W]+", line):
            return line[:90]
    return ""


def pretty(stem: str) -> str:
    s = re.sub(r"[_]+", " ", stem)
    s = re.sub(r"(?<=[a-z])-(?=[A-Z])", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def split_long(title: str, text: str):
    """Yield (title, text) pieces no longer than MAX_CHUNK, cut at line breaks."""
    if len(text) <= MAX_CHUNK:
        yield title, text
        return
    buf, n = [], 0
    part = 1
    for line in text.splitlines():
        if n + len(line) > MAX_CHUNK and buf:
            yield (title if part == 1 else f"{title} ({part})"), "\n".join(buf)
            part += 1
            buf, n = [], 0
        buf.append(line)
        n += len(line) + 1
    if buf:
        yield (title if part == 1 else f"{title} ({part})"), "\n".join(buf)


def sections_by_heading(text: str, pattern: str):
    """Split text on heading lines matching pattern; yields (heading, body)."""
    out, head, body = [], "", []
    for line in text.splitlines():
        m = re.match(pattern, line)
        if m:
            if "".join(body).strip():
                out.append((head, "\n".join(body)))
            head, body = m.group(1).strip(), []
        else:
            body.append(line)
    if "".join(body).strip():
        out.append((head, "\n".join(body)))
    return out


class _HTMLText(HTMLParser):
    """HTML -> text with '## ' marking h1-h3, skipping script/style/nav."""

    SKIP = {"script", "style", "noscript", "nav", "svg"}

    def __init__(self):
        super().__init__()
        self.parts, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
        elif tag in ("h1", "h2", "h3"):
            self.parts.append("\n## ")
        elif tag in ("p", "li", "br", "div", "tr", "h4", "h5", "h6"):
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.skip:
            self.skip -= 1
        elif tag in ("h1", "h2", "h3"):
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def extract(path: Path):
    """Yield (page or None, title, text) for one file."""
    ext = path.suffix.lower()
    if ext == ".pdf":
        import pymupdf

        with pymupdf.open(path) as doc:
            for i, page in enumerate(doc):
                t = clean(page.get_text())
                if len(t) >= 40:
                    for title, part in split_long(first_line(t) or f"Page {i + 1}", t):
                        yield i + 1, title, part
        return
    if ext in (".html", ".htm"):
        p = _HTMLText()
        p.feed(path.read_text(encoding="utf-8", errors="ignore"))
        text = html.unescape("".join(p.parts))
        secs = sections_by_heading(text, r"^## (.+)$")
    elif ext == ".ipynb":
        nb = json.loads(path.read_text(encoding="utf-8", errors="ignore"))
        cells = ["".join(c.get("source", [])) for c in nb.get("cells", []) if c.get("cell_type") in ("markdown", "code")]
        secs = sections_by_heading("\n".join(cells), r"^#{1,3} (.+)$")
    elif ext in (".md", ".markdown"):
        secs = sections_by_heading(path.read_text(encoding="utf-8", errors="ignore"), r"^#{1,3} (.+)$")
    else:  # .txt: paragraphs gathered into chunks
        secs = [("", path.read_text(encoding="utf-8", errors="ignore"))]
    for head, body in secs:
        body = clean(body)
        if len(body) < 40:
            continue
        for title, part in split_long(head or first_line(body) or pretty(path.stem), body):
            yield None, title, part


# ------------------------------------------------------------------ concepts
TOKEN = re.compile(r"[A-Za-z][A-Za-z0-9+#'\-]*[A-Za-z0-9+#]|[A-Za-z]")


def grams(text: str):
    toks = TOKEN.findall(text)
    low = [t.lower().strip("'") for t in toks]
    for n in (1, 2, 3):
        for i in range(len(toks) - n + 1):
            w = low[i : i + n]
            if any(x in STOP for x in w) or any(len(x) < 2 for x in w):
                continue
            if n == 1 and (len(w[0]) < 3 and not toks[i].isupper()):
                continue
            yield " ".join(w), " ".join(toks[i : i + n])


def read_vocab(path: Path):
    topics, terms, cur = {}, [], "general"
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        m = re.fullmatch(r"\[(.+?)\](?:\s*(.+))?", line)
        if m:
            cur = re.sub(r"\W+", "-", m.group(1).lower()).strip("-")
            topics[cur] = m.group(2) or m.group(1).replace("-", " ").title()
            continue
        names = [x.strip() for x in line.split("|") if x.strip()]
        terms.append({"t": names[0], "aka": names[1:], "topic": cur})
    return topics, terms


def build_concepts(chunks: list[dict], cfg: dict) -> dict:
    texts = [(c["title"] + "\n" + c["text"]) for c in chunks]
    low = [t.lower() for t in texts]
    N = len(chunks)
    # topics: each lecture is a topic when there are a handful; otherwise one per kind
    lect_docs = sorted({c["doc"] for c in chunks if c["kind"] == "lecture"})
    per_doc = 0 < len(lect_docs) <= 12

    def group(c):
        if c["kind"] == "lecture" and per_doc:
            return "doc-" + re.sub(r"\W+", "-", c["doc"].lower()).strip("-")
        return c["kind"]

    label = {
        "lecture": "Lectures", "assignment": "Assignments", "course-page": "Course site", "reading": "Readings",
        "notes": "Notes", "exam": "Exams", "solution": "Exams", "other": "Other",
    }
    groups = [group(c) for c in chunks]

    def natural(x):
        return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", x)]

    def topic_label(doc):
        # "L4-ParallelismBasics" -> "Parallelism Basics", "11ModelBuilding" -> "Model Building"
        t = re.sub(r"^(?:[Ll](?:ecture)?|[Ww](?:eek)?|[Cc]h(?:apter)?|[Uu]nit)?\s*\d+[\s\-_.:]*", "", doc) or doc
        t = re.sub(r"(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", " ", t).replace("-", " ").replace("_", " ")
        t = re.sub(r"\s+", " ", t).strip()
        return (t[:1].upper() + t[1:])[:28]

    topic_names = {}
    # lectures in course order (L2 before L10), then the other kinds
    for c, g in sorted(zip(chunks, groups), key=lambda cg: (not cg[1].startswith("doc-"), natural(cg[0]["doc"]))):
        topic_names.setdefault(g, topic_label(c["doc"]) if g.startswith("doc-") else label.get(g, g.title()))

    vocab = rel(cfg, cfg.get("vocab"))
    if vocab and vocab.exists():
        vt, vterms = read_vocab(vocab)
        cands = []
        for v in vterms:
            names = [v["t"], *v["aka"]]
            pats = [re.compile(r"(?<![a-z0-9])" + re.escape(n.lower()) + r"(?![a-z0-9])") for n in names]
            hits = [i for i, t in enumerate(low) if any(p.search(t) for p in pats)]
            if hits:
                tf = sum(len(p.findall(low[i])) for i in hits for p in pats)
                cands.append({"t": v["t"], "aka": v["aka"], "topic": v["topic"], "hits": hits, "score": math.log1p(tf) * math.log1p(len(hits))})
        topic_names = vt
    else:
        # Boilerplate (slide footers, page headers, form fields) repeats verbatim across many pages;
        # code is full of identifiers. Neither is a concept, so both are left out of the counting.
        def norm(line):
            return re.sub(r"\d+", "#", line.strip().lower())

        line_df = Counter()
        for t in texts:
            line_df.update({norm(x) for x in t.splitlines() if x.strip()})
        rep = max(4, int(0.03 * N))
        codeish = re.compile(r"[;{}=<>\[\]]|\w\(|^\s*(def|class|import|return|for|if|print)\b|\w_\w")

        def prose(t):
            return "\n".join(x for x in t.splitlines() if line_df[norm(x)] < rep and not codeish.search(x))

        body = [prose(t) for t in texts]
        titles = [c["title"] if line_df[norm(c["title"])] < rep else "" for c in chunks]
        tf, df, title_hits, forms, where = Counter(), Counter(), Counter(), defaultdict(Counter), defaultdict(set)
        docs_of = defaultdict(set)
        for i, c in enumerate(chunks):
            seen = set()
            for g, orig in grams(body[i]):
                tf[g] += 1
                forms[g][orig] += 1
                if g not in seen:
                    seen.add(g)
                    df[g] += 1
                    where[g].add(i)
                    docs_of[g].add(c["doc"])
            for g, _ in grams(titles[i]):
                title_hits[g] += 1
        n_docs = len({c["doc"] for c in chunks})
        ignore = {x.lower() for x in cfg.get("ignore", [])}
        cands = []
        for g, n in tf.items():
            if df[g] < 2 or n < 3 or g.replace(" ", "").isdigit():
                continue
            k = g.count(" ") + 1
            score = math.log1p(n) * math.log1p(N / df[g]) * (1 + 0.6 * min(title_hits[g], 4)) * (1.0, 1.5, 1.6)[k - 1]
            score *= math.log1p(len(docs_of[g]))  # a concept recurs across documents, not just one
            if df[g] > 0.4 * N or len(docs_of[g]) > 0.6 * n_docs:  # everywhere (course name, filler)
                score *= 0.3
            # plain single words are rarely the concept; acronyms (API), names (Python) and
            # identifiers (HTTP2, JavaScript) are
            low_share = sum(v for f, v in forms[g].items() if f == f.lower()) / n
            # judged on the usual spelling: one ALL-CAPS slide heading doesn't make "access" an acronym
            special = re.search(r"[A-Z]{2}|\d|[a-z][A-Z]", forms[g].most_common(1)[0][0])
            if k == 1 and low_share > 0.2 and not special:
                score *= 0.22
            # a capitalised word that is only ever capitalised at the start of a line ("Please",
            # "Optional") is not a name; a real name is capitalised mid-sentence too ("with Python")
            if k == 1 and low_share <= 0.2 and not special:
                cap = forms[g].most_common(1)[0][0]
                mid = sum(len(re.findall(r"[a-z,;:] " + re.escape(cap) + r"\b", b)) for b in (body[i] for i in where[g]))
                if mid < 2:
                    score *= 0.35
            # labels, not concepts: Q3, PA1, HW2, L4
            if re.fullmatch(r"(q|pa|hw|lab|l|p|ex|problem|question)\d+[a-z]?", g):
                continue
            if g in ignore:
                continue
            # display form: the most common spelling, but lower case when the capital is only sentence-initial
            form = forms[g].most_common(1)[0][0]
            lower = sum(v for f, v in forms[g].items() if f == f.lower())
            if form != form.lower() and not any(w.isupper() and len(w) > 1 for w in form.split()) and lower >= 0.3 * n:
                form = form.lower()
            cands.append({"g": g, "t": form, "aka": [], "hits": sorted(where[g]), "score": score})
        cands.sort(key=lambda x: (-x["score"], x["g"]))
        kept, keys = [], set()
        for x in cands:
            g = x["g"]
            # a word mostly seen inside a longer kept phrase adds nothing on its own
            if any(g in k.split(" ") or (" " in g and g in k) for k in keys if k != g):
                inside = sum(tf[k] for k in keys if g in k and k != g)
                if inside > 0.6 * tf[g]:
                    continue
            if g.endswith("s") and g[:-1] in keys or g + "s" in keys:
                continue
            # overlapping phrases ("machine learning competition" / "learning competition challenge")
            w = g.split(" ")
            if len(w) > 1 and any(len(k.split(" ")) > 1 and len(set(zip(w, w[1:])) & set(zip(k.split(" "), k.split(" ")[1:]))) for k in keys):
                continue
            kept.append(x)
            keys.add(g)
            if len(kept) >= min(250, cfg["max_concepts"]) * 2:
                break
        cands = kept
        for x in cands:
            by = Counter(groups[i] for i in x["hits"])
            x["topic"] = by.most_common(1)[0][0]
    cands.sort(key=lambda x: (-x["score"], x["t"].lower()))
    cands = cands[: min(250, cfg["max_concepts"])]  # the word map's highlight table holds 256
    top = max((x["score"] for x in cands), default=1)
    sets = [set(x["hits"]) for x in cands]
    terms = []
    for i, x in enumerate(cands):
        rels = []
        for j, other in enumerate(cands):
            if i == j:
                continue
            inter = len(sets[i] & sets[j])
            if inter >= 2:
                jac = inter / len(sets[i] | sets[j])
                if jac > 0.07:
                    rels.append((jac, other["t"]))
        rels.sort(reverse=True)
        terms.append(
            {
                "t": x["t"], "aka": x["aka"], "w": round(max(0.05, (x["score"] / top) ** 0.6), 3), "n": len(x["hits"]),
                "topic": x["topic"], "rel": [r for _, r in rels[:6]],
            }
        )
    used = {t["topic"] for t in terms}
    return {"topics": {k: v for k, v in topic_names.items() if k in used}, "terms": terms}


# ------------------------------------------------------------------ figure
def build_figure(src: Path, enhance_tones: bool) -> bool:
    """Cut the subject out of any image (keeps real transparency; otherwise removes a plain
    light or dark backdrop by flood fill from the border) -> OUT/figure.png, 256 px square."""
    import numpy as np
    from collections import deque
    from PIL import Image, ImageFilter

    sys.path.insert(0, str(ROOT / "tools"))
    from shapes import enhance, local_tone  # noqa: E402

    im = Image.open(src).convert("RGBA")
    im.thumbnail((640, 640), Image.LANCZOS)
    a = np.array(im).astype(np.int32)
    h, w, _ = a.shape
    alpha = a[..., 3]
    if (alpha < 128).mean() < 0.05:
        rgb = a[..., :3]
        lum = rgb.mean(-1)
        sat = rgb.max(-1) - rgb.min(-1)
        corners = np.concatenate([lum[:4, :4].ravel(), lum[:4, -4:].ravel(), lum[-4:, :4].ravel(), lum[-4:, -4:].ravel()])
        dark = corners.mean() < 90
        tone = np.abs(lum - np.median(corners))
        bgish = (tone < 38) & (sat < 60)
        bg = np.zeros((h, w), bool)
        q = deque([(y, x) for y in range(h) for x in (0, w - 1)] + [(y, x) for x in range(w) for y in (0, h - 1)])
        while q:
            y, x = q.popleft()
            if not (0 <= y < h and 0 <= x < w) or bg[y, x] or not bgish[y, x]:
                continue
            bg[y, x] = True
            q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
        if 0.04 < bg.mean() < 0.9:
            alpha = np.where(bg, 0, 255)
            print(f"  figure: removed a {'dark' if dark else 'light'} backdrop ({bg.mean():.0%} of the image)")
        else:
            alpha = np.full((h, w), 255)
            print("  figure: no plain backdrop found; the whole image is the shape")
    mask = Image.fromarray(alpha.astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    fig = Image.fromarray(a[..., :3].astype(np.uint8)).convert("RGBA")
    fig.putalpha(mask)
    side = max(h, w)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(fig, ((side - w) // 2, (side - h) // 2))
    out = sq.resize((256, 256), Image.LANCZOS)
    if enhance_tones:
        # the treatment that made the showcase portrait read: stretch, deepen the mid-tones so
        # highlights separate, then lift dark regions locally (the page skips its own lift: "lift": 0)
        out = enhance(out)
        a = np.array(out).astype(np.float32)
        a[..., :3] = 255.0 * np.power(a[..., :3] / 255.0, 1.35)
        out = local_tone(Image.fromarray(a.astype(np.uint8), "RGBA"))
    out.save(OUT / "figure.png", optimize=True)
    return True


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="my-course/course.json")
    ap.add_argument("--check", action="store_true", help="only verify an existing build")
    args = ap.parse_args()
    if args.check:
        sys.exit(check())
    cfg = load_config((ROOT / args.config).resolve() if not Path(args.config).is_absolute() else Path(args.config))
    mats = rel(cfg, cfg["materials"])
    if not mats or not mats.is_dir():
        sys.exit(f"Materials folder not found: {mats}")

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "materials").mkdir(parents=True)
    chunks: list[dict] = []

    def add(kind, doc, title, page, url, text):
        chunks.append({"id": len(chunks), "kind": kind, "doc": doc, "topic": "", "title": title, "page": page, "url": url, "text": text})

    files = sorted(p for p in mats.rglob("*") if p.is_file() and p.suffix.lower() in SUPPORTED and not p.name.startswith((".", "~$")))
    # "exclude": glob patterns (relative to materials/) the search should never pull from
    import fnmatch
    pats = [x.lower() for x in cfg.get("exclude", [])]
    left_out = [p for p in files if any(fnmatch.fnmatch(p.relative_to(mats).as_posix().lower(), x) for x in pats)]
    files = [p for p in files if p not in left_out]
    if left_out:
        print(f"excluded: {len(left_out)} files by \"exclude\" ({', '.join(p.name for p in left_out[:4])}{'…' if len(left_out) > 4 else ''})")
    skipped = sorted(p for p in mats.rglob("*") if p.is_file() and p.suffix.lower() not in SUPPORTED and not p.name.startswith("."))
    print(f"materials: {len(files)} files" + (f" ({len(skipped)} unsupported skipped: {', '.join(p.suffix for p in skipped[:5])})" if skipped else ""))
    for f in files:
        r = f.relative_to(mats)
        kind = KIND_OF_FOLDER.get(r.parts[0].lower(), "other") if len(r.parts) > 1 else "other"
        dest = OUT / "materials" / r
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, dest)
        url = WEB + "materials/" + r.as_posix()
        n0 = len(chunks)
        for page, title, text in extract(f):
            add(kind, pretty(f.stem), title, page, f"{url}#page={page}" if page else url, text)
        print(f"  {r.as_posix():60s} {kind:12s} {len(chunks) - n0:4d} passages")

    exams_out, sol_out = [], None
    if cfg.get("exams") or cfg.get("solutions"):
        (OUT / "exams").mkdir()

    def thumbs(pdf: Path, pages=(1, 2)) -> list[str]:
        """Page previews for an exam card (tools/thumbs.py); none if PyMuPDF or Pillow is missing."""
        sys.path.insert(0, str(ROOT / "tools"))
        try:
            from thumbs import render
            return [WEB + "thumbs/" + t.name for t in render(pdf, OUT / "thumbs", pages)]
        except Exception as err:  # noqa: BLE001 - previews are optional
            print(f"  (no page previews for {pdf.name}: {err})")
            return []

    for i, e in enumerate(cfg.get("exams") or []):
        src = rel(cfg, e["file"])
        shutil.copy2(src, OUT / "exams" / src.name)
        href = WEB + "exams/" + src.name
        v = e.get("v") or chr(ord("A") + i)
        for page, title, text in extract(src):
            add("exam", f"Practice exam {v}", title, page, f"{href}#page={page}" if page else href, text)
        exams_out.append({"v": v, "name": e.get("name", "Exam " + v), "href": href, "title": e.get("title", src.stem), "blurb": e.get("blurb", ""), "meta": e.get("meta", []), "thumbs": thumbs(src, tuple(e.get("preview_pages", (1, 2))))})
    if cfg.get("solutions"):
        s = cfg["solutions"]
        src = rel(cfg, s["file"])
        shutil.copy2(src, OUT / "exams" / src.name)
        href = WEB + "exams/" + src.name
        for page, title, text in extract(src):
            add("solution", "Worked solutions", title, page, f"{href}#page={page}" if page else href, text)
        sol_out = {"v": s.get("v", "✓"), "href": href, "title": s.get("title", "Worked solutions"), "blurb": s.get("blurb", ""), "thumbs": thumbs(src, tuple(s.get("preview_pages", (1, 2))))}
    if not chunks:
        sys.exit("No text found in the materials. Add PDFs, HTML, Markdown, TXT or notebooks under materials/<kind>/.")

    concepts = build_concepts(chunks, cfg)
    figures = [{"label": "Cloud", "src": None, "icon": "cloud"}]
    fig = rel(cfg, cfg.get("figure"))
    if fig:
        if not fig.exists():
            sys.exit(f"figure not found: {fig}")
        build_figure(fig, cfg.get("figure_enhance", True))
        enh = cfg.get("figure_enhance", True)
        figures.insert(0, {
            "label": cfg.get("figure_label", "Figure"), "src": WEB + "figure.png", "icon": cfg.get("figure_icon", "prof"),
            "scale": cfg.get("figure_scale", 1.0),
            # contour words + flow-aligned words + tight packing: the portrait settings of the showcase
            **({"lift": 0, "layout": {"edges": True, "flow": True, "gapK": 0.1}} if enh else {}),
        })

    name = cfg.get("course", "Your course")
    # the course + term tag that goes into every title, e.g. "COURSE 101 TERM"
    tag = cfg.get("tag") or " ".join(x for x in (name, cfg.get("term")) if x)
    eyebrow = " · ".join(x for x in (tag, cfg.get("school")) if x)
    n = len(exams_out)
    count = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] if n <= 10 else str(n)
    site = {
        "text": {
            "pageTitle": f"{''.join(cfg.get('site_title', ['RE-The', 'Prof']))} · {tag}",
            "eyebrow": eyebrow,
            "title": cfg.get("site_title", ["RE‑The", "Prof"]),
            "lede": cfg.get("lede")
            or f"{len(concepts['terms'])} concepts from {tag}"
            + (", set in the shape of the figure you gave it" if fig else ", scattered as a word map")
            + ". Hover to read them, click one to search every page of the course.",
            "searchEyebrow": f"Search engine · {tag}",
            "searchTitle": f"Ask anything about {tag}.",
            "searchSub": f"Search a word, a phrase or a whole concept across all of {tag}"
            + (", practice exams included" if exams_out else "")
            + ". Every result opens at the page it comes from.",
            "examsEyebrow": f"The output · {tag}",
            "examsTitle": cfg.get("exams_title", f"{count} {tag} Practice Exam{'s' if n != 1 else ''}, written in their voice."),
            "examsSub": cfg.get("exams_sub"),
            "examsAreas": cfg.get("exams_areas", ""),
            "footer": cfg.get("footer"),
        },
        "figures": figures,
        "exams": exams_out,
        "solutions": sol_out,
        "stat3": {"label": "practice exams", "value": len(exams_out)} if exams_out else None,
    }
    if cfg.get("suggest"):
        site["suggest"] = cfg["suggest"]
    # "search_default": the categories the search starts with (folder names or "exams"); the
    # visitor can still change it on the page (category chips, or Sources for single documents)
    if cfg.get("search_default"):
        alias = {**KIND_OF_FOLDER, "exams": "exam", "exam": "exam", "practice": "exam", "other": "other"}
        site["searchDefault"] = sorted({alias.get(x.lower(), x.lower()) for x in cfg["search_default"]})
    site["text"] = {k: v for k, v in site["text"].items() if v is not None}

    (OUT / "chunks.json").write_text(json.dumps(chunks, ensure_ascii=False), encoding="utf-8")
    (OUT / "concepts.json").write_text(json.dumps(concepts, ensure_ascii=False), encoding="utf-8")
    (OUT / "site.json").write_text(json.dumps(site, ensure_ascii=False, indent=1), encoding="utf-8")
    kinds = Counter(c["kind"] for c in chunks)
    print(f"passages: {len(chunks)} ({', '.join(f'{k} {n}' for k, n in sorted(kinds.items()))})")
    print(f"concepts: {len(concepts['terms'])} in {len(concepts['topics'])} topics; top: {', '.join(t['t'] for t in concepts['terms'][:8])}")
    print(f"figure:   {'yes' if fig else 'none (scatter cloud)'}   exams: {len(exams_out)}   solutions: {'yes' if sol_out else 'no'}")


def check() -> int:
    """Verify a build is complete and consistent. Exit code 0 = the course page will work."""
    problems = []
    need = ["chunks.json", "concepts.json", "site.json", "embeddings.bin", "embeddings.json"]
    for f in need:
        if not (OUT / f).exists():
            problems.append(f"missing {f}")
    if not problems:
        chunks = json.loads((OUT / "chunks.json").read_text(encoding="utf-8"))
        meta = json.loads((OUT / "embeddings.json").read_text(encoding="utf-8"))
        concepts = json.loads((OUT / "concepts.json").read_text(encoding="utf-8"))
        site = json.loads((OUT / "site.json").read_text(encoding="utf-8"))
        if meta["count"] != len(chunks) or (OUT / "embeddings.bin").stat().st_size != meta["count"] * meta["dim"]:
            problems.append("embeddings do not match chunks.json: run  npm run course  again")
        if not 1 <= len(concepts["terms"]) <= 256:
            problems.append(f"concepts.json has {len(concepts['terms'])} terms (needs 1-256)")
        for c in chunks:
            p = OUT.parent / c["url"].split("#")[0]
            if not p.exists():
                problems.append(f"chunk {c['id']} points at a missing file: {c['url']}")
                break
        for f in site.get("figures", []):
            if f.get("src") and not (OUT.parent / f["src"]).exists():
                problems.append(f"missing figure {f['src']}")
        for e in site.get("exams", []) + ([site["solutions"]] if site.get("solutions") else []):
            if not (OUT.parent / e["href"]).exists():
                problems.append(f"missing exam {e['href']}")
    if problems:
        print("course build: NOT OK\n  " + "\n  ".join(problems))
        return 1
    print(f"course data: OK ({len(chunks)} passages, {len(concepts['terms'])} concepts, {len(site.get('exams', []))} exams)")
    return 0


if __name__ == "__main__":
    main()

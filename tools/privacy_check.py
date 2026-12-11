"""Privacy gate. Fails (exit 1) if anything personal could be published.

Scans every file under the given folder (the built site, normally dist/):
  * PDFs: page text, metadata, XMP, every link URI / file target
  * zips: every member name and every member's bytes
  * the command's package (re-theprof-<version>.tgz): every file name and every file's bytes
  * everything else: raw bytes decoded as text
and also checks that every file is either on the allowlist (content-manifest.json)
or a known build product.

Writes privacy-report.md next to the repo root.

Usage:  python tools/privacy_check.py dist
        python tools/privacy_check.py --repo     (every git-tracked file, deny patterns only)
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import tarfile
import zipfile
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent

# What must never ship. Generic shapes (local paths, email domains, PIDs) and the file names of
# the author's private documents are plain patterns. The author's identifiers (name, usernames,
# emails) and personal results are stored only as salted hashes, so this public file does not
# itself reveal them: text is cut into words, and each word (plus its first 5-6 letters), each run
# of 2-3 words and each fraction like "a / b" is hashed and looked up.
DENY = [
    (r"gmail\.com", "personal email domain"),
    (r"C:[/\\]Users", "local Windows path"),
    (r"C%3A", "URL-encoded local path"),
    (r"file:///", "local file link"),
    (r"Graded_?midterm", "graded midterm"),
    (r"Cheat_Sheet", "personal cheat sheet"),
    (r"Final-Study-Guide", "self-made study guide"),
    (r"Final-Prep-solutions", "Canvas-only prep sheet"),
    (r"Mid-solutions", "Canvas-only midterm key"),
    (r"(?<![0-9A-Fa-f])A1\d{7}(?![0-9A-Fa-f])", "student PID pattern"),
]
SALT = "re-theprof/privacy:"
DENY_HASH = {
    "10e72b273300b8350602": "author name / Windows user",
    "2d89b7fcc505bd6855cb": "personal email",
    "b862b45a807664713e2d": "university username",
    "1b81148b3f67bf29e373": "classmate email",
    "4cbab16916c2c9dcf688": "midterm score",
    "f0b4a49521754680bcc6": "personal cheat-sheet section",
    "ebcd98f2265c81f937a2": "personal cheat-sheet section",
}


def _h(s: str) -> str:
    return hashlib.sha256((SALT + s).encode()).hexdigest()[:20]


_WORD = re.compile(r"[a-z0-9]+")
_FRAC = re.compile(r"(?<![\d/])(\d{1,3})\s*/\s*(\d{1,3})(?![\d/])")


def hashed_hits(text: str):
    """(start, end, reason) of every hashed identifier in text."""
    low = text.lower()
    words = [(m.start(), m.end(), m.group()) for m in _WORD.finditer(low)]
    for i, (s, e, w) in enumerate(words):
        for cand in {w, w[:5], w[:6]}:
            why = DENY_HASH.get(_h(cand))
            if why:
                yield s, e, why
        for n in (2, 3):
            if i + n <= len(words):
                why = DENY_HASH.get(_h(" ".join(x[2] for x in words[i:i + n])))
                if why:
                    yield s, words[i + n - 1][1], why
    for m in _FRAC.finditer(low):
        why = DENY_HASH.get(_h(f"{m.group(1)}/{m.group(2)}"))
        if why:
            yield m.start(), m.end(), why


DENY_RE = [(re.compile(p, re.I), why) for p, why in DENY]

# Reviewed false positives inside the professor's own published materials.
# (file, substring of the flagged context) -> reason
# The PA5 statement's text is also copied into the search index, so these match in any file.
KNOWN_OK = [
    ("*", "a10000000", "placeholder PID printed in the PA5 assignment statement"),
    ("*", "/ds102-wi22-a00-public/", "the PA5 statement's own relative link to its public dataset"),
]


def known_ok(where: str, ctx: str) -> bool:
    return any((f == "*" or f in where) and sub in ctx for f, sub, _ in KNOWN_OK)

# Build products allowed in addition to the manifest.
BUILD_PREFIXES = ("assets/", "data/", "pipeline/", "fonts/")
BUILD_FILES = {"index.html", "doraemon/index.html", "favicon.svg", ".nojekyll", "AGENTS.md", "og.png",
               # the logo and browser icons
               "logo.svg", "logo-light.svg", "favicon.ico", "favicon-16.png", "favicon-32.png", "apple-touch-icon.png",
               "icon-192.png", "icon-512.png", "icon-maskable-512.png", "site.webmanifest"}


def scan_text(text: str, where: str, hits: list):
    for rx, why in DENY_RE:
        for m in rx.finditer(text):
            s = max(0, m.start() - 40)
            hits.append((where, why, text[s:m.end() + 40].replace("\n", " ")))
    for s0, e0, why in hashed_hits(text):
        s = max(0, s0 - 40)
        hits.append((where, why, text[s:e0 + 40].replace("\n", " ")))


def scan_pdf(path: Path, rel: str, hits: list):
    doc = pymupdf.open(path)
    scan_text(json.dumps(doc.metadata), f"{rel} [metadata]", hits)
    scan_text(doc.get_xml_metadata() or "", f"{rel} [xmp]", hits)
    for i, page in enumerate(doc):
        scan_text(page.get_text(), f"{rel} p{i + 1}", hits)
        for link in page.get_links():
            target = str(link.get("uri") or link.get("file") or "")
            scan_text(target, f"{rel} p{i + 1} [link]", hits)
            if link.get("file"):
                hits.append((f"{rel} p{i + 1} [link]", "link to a local file", target))
    for f in range(doc.embfile_count()):
        hits.append((rel, "embedded file in PDF", doc.embfile_info(f)["name"]))


def scan_zip(path: Path, rel: str, hits: list):
    with zipfile.ZipFile(path) as z:
        for info in z.infolist():
            scan_text(info.filename, f"{rel} :: name", hits)
            if "__MACOSX" in info.filename or ".DS_Store" in info.filename or "/.git/" in info.filename:
                hits.append((rel, "junk member in zip", info.filename))
            if not info.is_dir():
                scan_text(z.read(info).decode("latin-1"), f"{rel} :: {info.filename}", hits)


def scan_tgz(path: Path, rel: str, hits: list):
    """The one-line command's npm package: every file name and every file inside."""
    with tarfile.open(path, "r:gz") as t:
        for m in t.getmembers():
            scan_text(m.name, f"{rel} :: name", hits)
            if m.isfile():
                scan_text(t.extractfile(m).read().decode("latin-1"), f"{rel} :: {m.name}", hits)
            if "course-data/" in m.name or "node_modules/" in m.name:
                hits.append((rel, "course data or dependencies in the package", m.name))


def scan_file(path: Path, rel: str, hits: list):
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        scan_pdf(path, rel, hits)
    elif suffix == ".zip":
        scan_zip(path, rel, hits)
    elif suffix == ".tgz":
        scan_tgz(path, rel, hits)
    else:
        scan_text(path.read_bytes().decode("utf-8", "replace"), rel, hits)


def main_repo() -> int:
    import subprocess
    files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.splitlines()
    hits: list = []
    n = 0
    for rel in filter(None, files):
        if rel in ("tools/privacy_check.py", "privacy-report.md"):
            continue  # the patterns themselves (obfuscated) / this tool's own output
        if not (ROOT / rel).is_file():
            continue  # deleted in the working tree: it will not be committed
        scan_file(ROOT / rel, rel, hits)
        n += 1
    hits = [h for h in hits if not known_ok(h[0], h[2])]
    for w, why, ctx in hits[:80]:
        print(f"FAIL  {why:32s} {w}  {ctx[:100]!r}")
    print(f"{'FAIL' if hits else 'PASS'}: {n} repo files, {len(hits)} findings")
    return 1 if hits else 0


def main(target: str) -> int:
    base = (ROOT / target).resolve()
    manifest = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    allowed = {e["public"]: e for e in manifest["files"]}

    hits: list = []
    rows = []
    for path in sorted(p for p in base.rglob("*") if p.is_file()):
        rel = path.relative_to(base).as_posix()
        if rel in allowed:
            origin = allowed[rel]["category"]
        elif rel in BUILD_FILES or rel.startswith(BUILD_PREFIXES) or re.fullmatch(r"re-theprof-\d+\.\d+\.\d+\.tgz", rel):
            origin = "site build product"
        else:
            origin = "NOT ALLOWLISTED"
            hits.append((rel, "file not on the allowlist", ""))
        scan_file(path, rel, hits)
        rows.append((rel, origin, path.stat().st_size))

    hits = [h for h in hits if not known_ok(h[0], h[2])]
    total = sum(r[2] for r in rows)
    lines = [
        "# Privacy report",
        "",
        f"Scanned `{target}`: {len(rows)} files, {total / 1e6:.1f} MB.",
        "",
        f"**Result: {'FAIL' if hits else 'PASS'}** ({len(hits)} findings)",
        "",
    ]
    if hits:
        lines += ["## Findings", "", "| Where | Why | Context |", "|---|---|---|"]
        lines += [f"| `{w}` | {why} | `{ctx[:120]}` |" for w, why, ctx in hits[:500]]
        lines.append("")
    lines += ["## Published files", "", "| File | Origin | Size |", "|---|---|---|"]
    lines += [f"| `{r}` | {o} | {s / 1e3:,.0f} KB |" for r, o, s in rows]
    (ROOT / "privacy-report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    for w, why, ctx in hits[:60]:
        print(f"FAIL  {why:32s} {w}  {ctx[:100]!r}")
    print(f"{'FAIL' if hits else 'PASS'}: {len(rows)} files, {len(hits)} findings -> privacy-report.md")
    return 1 if hits else 0


if __name__ == "__main__":
    if sys.argv[1:2] == ["--repo"]:
        sys.exit(main_repo())
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "dist"))

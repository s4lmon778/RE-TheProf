"""Allowlist-only ingest.

Copies ONLY the files named in content-manifest.json from a local course folder
into public/. Nothing is picked up by folder glob. Course files are verified by
SHA-256 against the hashes recorded when they were downloaded from the public
course site; generated exams are scrubbed (local file links removed, citations
re-pointed at the hosted lecture PDFs, metadata reset).

Usage:
    python tools/ingest.py --src "<path to your course folder>"
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import shutil
import sys
import zipfile
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
SITE_URL = "https://s4lmon778.github.io/RE-TheProf"

# Junk that must never ride along inside a published zip.
ZIP_JUNK = ("__MACOSX/", ".DS_Store", "/~$", ".ipynb_checkpoints/", "/.git/")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def clean_zip(src: Path, dst: Path) -> list[str]:
    kept = []
    buf = io.BytesIO()
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zout:
        for info in zin.infolist():
            name = "/" + info.filename
            if any(j in name for j in ZIP_JUNK) or info.is_dir():
                continue
            zout.writestr(info.filename, zin.read(info.filename))
            kept.append(info.filename)
    dst.write_bytes(buf.getvalue())
    return kept


def scrub_pdf(src: Path, dst: Path, lecture_map: dict[str, str]) -> dict:
    """Remove every local-file link, re-point lecture citations, reset metadata."""
    doc = pymupdf.open(src)
    rewired = removed = 0
    for page in doc:
        for link in page.get_links():
            target = link.get("file") or link.get("uri") or ""
            if link["kind"] in (pymupdf.LINK_LAUNCH, pymupdf.LINK_URI, pymupdf.LINK_GOTOR) and not target.startswith("https://"):
                page.delete_link(link)
                fname = Path(target.replace("\\", "/")).name
                if fname in lecture_map:
                    page.insert_link({
                        "kind": pymupdf.LINK_URI,
                        "from": link["from"],
                        "uri": f"{SITE_URL}/{lecture_map[fname]}#page={int(link.get('page', 0)) + 1}",
                    })
                    rewired += 1
                else:
                    removed += 1
    doc.set_metadata({
        "title": doc.metadata.get("title") or src.stem.replace("_", " "),
        "author": "RE-TheProf (agent-generated practice material)",
        "subject": "DSC102 FA26 generated practice final",
        "keywords": "",
        "creator": "RE-TheProf pipeline",
        "producer": "RE-TheProf pipeline",
    })
    doc.del_xml_metadata()
    doc.save(dst, garbage=4, deflate=True, clean=True)
    return {"rewired_links": rewired, "removed_links": removed}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="local course folder (never written into the repo)")
    args = ap.parse_args()
    src_root = Path(args.src)

    manifest = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    lecture_map = {Path(e["public"]).name: e["public"] for e in manifest["files"] if e["public"].startswith("materials/Lectures/")}

    report = []
    ok = True
    for entry in manifest["files"]:
        src = src_root / entry["source"]
        dst = PUBLIC / entry["public"]
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not src.exists():
            print(f"MISSING  {entry['source']}")
            ok = False
            continue
        digest = sha256(src)
        if entry.get("sha256") and digest != entry["sha256"]:
            print(f"HASH MISMATCH  {entry['source']}  (refusing to publish)")
            ok = False
            continue
        action = entry.get("action", "copy")
        extra = {}
        if action == "copy":
            shutil.copyfile(src, dst)
        elif action == "clean_zip":
            extra["kept"] = len(clean_zip(src, dst))
        elif action == "scrub_pdf":
            extra = scrub_pdf(src, dst, lecture_map)
        else:
            raise SystemExit(f"unknown action {action}")
        report.append({"public": entry["public"], "category": entry["category"], "action": action, **extra})
        print(f"OK  {action:10s} {entry['public']}  {extra or ''}")

    (ROOT / "tools" / "ingest-report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

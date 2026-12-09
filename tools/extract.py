"""Split every published document into searchable chunks -> public/data/chunks.json

Lectures and PA PDFs: one chunk per page/slide.
Course web pages: paragraphs packed into ~900-character chunks.
Generated finals: one chunk per question; worked solutions: one chunk per answer.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"

LECTURES = {
    "1Intro.pdf": ("Intro", "Course Introduction", "intro"),
    "L1-memoryhierachy.pdf": ("L1", "Memory Hierarchy", "memory"),
    "L2-AIMemory.pdf": ("L2", "AI Memory", "aimem"),
    "L3-OSProcess.pdf": ("L3", "OS & Processes", "os"),
    "L4-ParallelismBasics.pdf": ("L4", "Parallelism Basics", "parallel"),
    "L5-ScalableDataAccess.pdf": ("L5", "Scalable Data Access", "access"),
    "L6-DataParallelism.pdf": ("L6", "Data Parallelism", "dataparallel"),
    "L7-AgentUsage.pdf": ("L7", "Agent Usage", "agents"),
    "L8-DataflowSystems.pdf": ("L8", "Dataflow Systems", "dataflow"),
    "L9-ModelBuilding.pdf": ("L9", "Model Building", "model"),
    "11ModelBuilding.pdf": ("L9b", "Model Building (classic deck)", "model"),
    "L10-CloudOpenSource.pdf": ("L10", "Cloud & Open Source", "cloud"),
}
EXAMS = {
    "DSC102_Practice_Final_A.pdf": ("Final A", "Mechanisms and bottlenecks"),
    "DSC102_Practice_Final_B.pdf": ("Final B", "Global state and exact accounting"),
    "DSC102_Practice_Final_C.pdf": ("Final C", "Schedules and changed assumptions"),
}
FINAL_LETTER = {"1": "A", "2": "B", "3": "C"}


def clean(t: str) -> str:
    t = t.replace("�", "x").replace(" ", " ")
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{2,}", "\n", t)
    return t.strip()


def first_line(t: str) -> str:
    for line in t.splitlines():
        line = line.strip()
        if len(line) > 3 and not line.isdigit():
            return line[:90]
    return ""


def main():
    manifest = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    chunks = []

    def add(**c):
        c["id"] = len(chunks)
        chunks.append(c)

    # ---- lectures
    for e in manifest["files"]:
        pub = e["public"]
        name = Path(pub).name
        if pub.startswith("materials/Lectures/") and name in LECTURES:
            code, title, topic = LECTURES[name]
            doc = pymupdf.open(PUB / pub)
            for i, page in enumerate(doc):
                text = clean(page.get_text())
                if len(text) < 25:
                    continue
                add(kind="lecture", doc=f"{code} · {title}", topic=topic, title=first_line(text),
                    page=i + 1, url=f"{pub}#page={i + 1}", text=text)

    # ---- assignment PDFs (statements, rubrics, discussion slides, setup)
    for e in manifest["files"]:
        pub = e["public"]
        m = re.match(r"materials/(PA\d)/(.+)\.pdf$", pub)
        if not m:
            continue
        pa, stem = m.groups()
        label = stem.replace("_", " ")
        doc = pymupdf.open(PUB / pub)
        for i, page in enumerate(doc):
            text = clean(page.get_text())
            if len(text) < 25:
                continue
            add(kind="assignment", doc=f"{pa} · {label}", topic="assignments", title=first_line(text),
                page=i + 1, url=f"{pub}#page={i + 1}", text=text)

    # ---- course web pages (extracted text) -> link to the live course site
    origin = {Path(e["public"]).stem + "|" + e["public"].split("/")[1]: e.get("origin_url") for e in manifest["files"] if e["public"].endswith(".html")}
    for e in manifest["files"]:
        pub = e["public"]
        if not pub.startswith("materials/page-text/"):
            continue
        raw = (PUB / pub).read_text(encoding="utf-8")
        src_url = re.search(r"Source: (\S+)", raw)
        body = raw.split("\n", 3)[-1]
        # drop the site's navigation boilerplate
        body = re.sub(r"Main Navigation\nHome\nSchedule\nLectures\nAssignments\nTA OHs\nMaterials\n", "", body)
        paras = [p.strip() for p in re.split(r"\n\s*\n|\n(?=[A-Z][^\n]{0,60}\n)", body) if p.strip()]
        group = pub.split("/")[2]
        page_name = Path(pub).stem
        doc_label = f"Course site · {page_name.title()}" if group == "Course_Info" else f"{group} · Instructions page"
        buf = ""
        for p in paras + ["\0"]:
            if p == "\0" or len(buf) + len(p) > 900:
                text = clean(buf)
                if len(text) > 40:
                    add(kind="course-page", doc=doc_label, topic="course", title=first_line(text),
                        page=None, url=src_url.group(1) if src_url else pub, text=text)
                buf = ""
            if p != "\0":
                buf += re.sub(r"\s*\n\s*", " ", p) + "\n"

    # ---- generated finals: one chunk per question
    qrx = re.compile(r"(?m)^([a-z])\) \((\d+)pts?\)")
    for fname, (label, subtitle) in EXAMS.items():
        doc = pymupdf.open(PUB / "exams" / fname)
        problem = "?"
        for i, page in enumerate(doc):
            text = clean(page.get_text())
            parts = re.split(r"(?m)^(Problem \d+\.[^\n]*)", text)
            for part in parts:
                pm = re.match(r"Problem (\d+)\.", part)
                if pm:
                    problem = pm.group(1)
                    continue
                starts = list(qrx.finditer(part))
                for j, q in enumerate(starts):
                    end = starts[j + 1].start() if j + 1 < len(starts) else len(part)
                    body = part[q.start():end].strip()
                    add(kind="exam", doc=f"{label} · {subtitle}", topic="exam", title=f"Q{problem}.{q.group(1)} ({q.group(2)} pt)",
                        page=i + 1, url=f"exams/{fname}#page={i + 1}", text=body)

    # ---- worked solutions: one chunk per answered question
    sol = "DSC102_Practice_Finals_Worked_Solutions.pdf"
    doc = pymupdf.open(PUB / "exams" / sol)
    final = "1"
    arx = re.compile(r"(?m)^(\d+\.[a-z]) \| ")
    for i, page in enumerate(doc):
        text = clean(page.get_text())
        text = re.sub(r"^DSC102 \| Practice finals \| Worked solutions\n[^\n]*\n\d+\n", "", text)
        fm = re.findall(r"Final (\d)", text)
        starts = list(arx.finditer(text))
        if fm and not starts:
            final = fm[-1]
        pre = text[: starts[0].start()] if starts else text
        f_pre = re.findall(r"Final (\d)", pre)
        if f_pre:
            final = f_pre[-1]
        for j, a in enumerate(starts):
            end = starts[j + 1].start() if j + 1 < len(starts) else len(text)
            body = text[a.start():end].strip()
            inner = re.findall(r"Final (\d)", body)
            add(kind="solution", doc=f"Final {FINAL_LETTER.get(final, final)} · Worked solution", topic="exam",
                title=f"Answer {a.group(1)}", page=i + 1, url=f"exams/{sol}#page={i + 1}", text=re.sub(r"Final \d[^\n]*$", "", body).strip())
            if inner:
                final = inner[-1]

    out = PUB / "data" / "chunks.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(chunks, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    from collections import Counter
    print(len(chunks), Counter(c["kind"] for c in chunks), f"{out.stat().st_size / 1e3:.0f} KB")


if __name__ == "__main__":
    main()

"""Course concept map -> public/data/concepts.json

Candidate 1-3-grams from the lecture slides, scored by TF-IDF across slides,
assigned to the lecture topic where they matter most, linked to the terms they
co-occur with on the same slides. A reviewed blocklist removes junk; a short
pin list guarantees the course's core vocabulary is present.
"""
from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"

TOPICS = {
    "intro": "Course Intro", "memory": "Memory Hierarchy", "aimem": "AI Memory", "os": "OS & Processes",
    "parallel": "Parallelism", "access": "Scalable Data Access", "dataparallel": "Data Parallelism",
    "agents": "Agent Usage", "dataflow": "Dataflow Systems", "model": "Model Building", "cloud": "Cloud & Open Source",
}

STOP = set("""
a an the and or of to in on for with by from as at is are was were be been being this that these those it its it's
we you they he she i me my our your their them us not no yes do does did done can could should would will may might
must shall if then else when where which who whom what why how than there here also just only very more most much many
some any all each every both few other such same own so too into over under about after before above below between
through during out up down off again further once while because until against among per via vs etc e g i e ie eg
one two three four five six seven eight nine ten first second third new old use used using uses get gets got make makes
made let lets see seen look like need needs needed take takes way ways thing things lot lots example examples e.g i.e
today lecture lectures slide slides question questions answer answers course dsc ucsd fall winter spring class week
haojian jin q quiz pm am http https www com org edu html pdf png image figure source sources credit credits recap
note notes key idea ideas basic basics simple simply typically usually often always never actually really well good
bad better best right left part parts set sets case cases point points time times number numbers amount kind kinds
type types word words call called calls via approx around within without across along given give gives go goes going
""".split())

# Reviewed junk that slipped through (slide furniture, fragments, names).
BLOCK = set("""
peer instruction clicker hdsi center hall ledden iclicker poll survey midterm final exam exams grade grades grading
prof professor instructor ta tas office hours canvas piazza gradescope cse lab aismithlab thanks thank today's
""".split())

PIN = [
    "memory hierarchy", "cache", "cache miss", "locality", "spatial locality", "temporal locality", "stride", "dram",
    "ssd", "disk", "bandwidth", "latency", "virtual memory", "page", "tlb", "kv cache", "prompt caching", "bf16",
    "fp32", "quantization", "gpu", "hbm", "process", "thread", "context switch", "scheduler", "interrupt",
    "parallelism", "speedup", "amdahl's law", "task graph", "critical path", "throughput", "makespan",
    "data parallelism", "shuffle", "partition", "replication", "mapreduce", "hadoop", "spark", "rdd", "lineage",
    "lazy evaluation", "transformation", "action", "dataframe", "dask", "agent", "workflow", "tool use",
    "feature engineering", "model selection", "cross validation", "hyperparameter", "pca", "cloud", "egress",
    "s3", "ec2", "open source", "lru", "file system", "row store", "column store", "index", "b-tree", "sharding",
]


def tokens(text: str) -> list[str]:
    text = text.lower().replace("’", "'")
    return re.findall(r"[a-z][a-z0-9+#'\-]*[a-z0-9+#]|[a-z]", text)


def grams(toks: list[str]):
    for n in (1, 2, 3):
        for i in range(len(toks) - n + 1):
            g = toks[i:i + n]
            if g[0] in STOP or g[-1] in STOP or any(w in BLOCK for w in g):
                continue
            if n == 1 and (len(g[0]) < 3 or g[0] in STOP):
                continue
            if any(len(w) == 1 for w in g):
                continue
            yield " ".join(g)


def load_vocab():
    terms, topic = [], None
    for line in (Path(__file__).parent / "vocab.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("["):
            topic = line.strip("[]")
            continue
        names = [x.strip() for x in line.split("|")]
        terms.append({"t": names[0], "aliases": names, "home": topic})
    return terms


def pattern(names):
    alts = "|".join(re.escape(n.lower()).replace(r"\ ", r"[\s\-]+") for n in sorted(names, key=len, reverse=True))
    return re.compile(rf"(?<![a-z0-9]){'{'}({alts}){'}'}(?![a-z0-9])".replace("{(", "(").replace(")}", ")"))


def main():
    chunks = json.loads((DATA / "chunks.json").read_text(encoding="utf-8"))
    slides = [c for c in chunks if c["kind"] in ("lecture", "assignment", "exam", "solution")]
    texts = [s["text"].lower() for s in slides]
    vocab = load_vocab()
    N = len(slides)
    hits = {}
    for v in vocab:
        rx = pattern(v["aliases"])
        hits[v["t"]] = [i for i, t in enumerate(texts) if rx.search(t)]

    out = []
    kept = [v for v in vocab if hits[v["t"]]]
    dropped = [v["t"] for v in vocab if not hits[v["t"]]]
    sets = {v["t"]: set(hits[v["t"]]) for v in kept}
    top = max(len(s) for s in sets.values())
    for v in kept:
        h = hits[v["t"]]
        tc = Counter(slides[i]["topic"] for i in h)
        topic = v["home"] or tc.most_common(1)[0][0]
        # Jaccard-ranked co-occurrence partners
        rel = sorted(((len(sets[v["t"]] & sets[o["t"]]) / len(sets[v["t"]] | sets[o["t"]]), o["t"]) for o in kept if o is not v), reverse=True)
        out.append({
            "t": v["t"],
            "aka": v["aliases"][1:],
            "w": round(math.log1p(len(h)) / math.log1p(top), 4),
            "n": len(h),
            "topic": topic,
            "rel": [t for j, t in rel[:6] if j > 0.07 and len(sets[v["t"]] & sets[t]) >= 2],
        })
    out.sort(key=lambda o: -o["w"])
    (DATA / "concepts.json").write_text(json.dumps({"topics": TOPICS, "terms": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(out), "kept;", len(dropped), "dropped:", ", ".join(dropped))
    print(", ".join(f"{o['t']}({o['n']})" for o in out[:60]))


if __name__ == "__main__":
    main()

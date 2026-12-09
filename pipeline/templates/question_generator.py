"""Parametric question generator skeleton.

One function per question family. Each draws its numbers from a seeded RNG, computes
the answer exactly (fractions, never floats) and builds every distractor from a named
misconception in the professor profile, so each wrong option is wrong for a reason.

    python question_generator.py exam_blueprint.json exams.json

The two families below are generic examples; replace them with your course's.
"""
from __future__ import annotations

import json
import sys
from fractions import Fraction as F
from random import Random

NONE = "None of the rest"


def fmt(x: F, unit: str = "") -> str:
    x = F(x)
    s = str(x.numerator) if x.denominator == 1 else f"{x.numerator}/{x.denominator}"
    return f"{s} {unit}".strip()


def make_question(rng: Random, qid: str, points: int, stem: str, answer: F, wrong: dict[str, F], *,
                  unit: str = "", detail: str, takeaway: str, ref: str, none_correct: bool = False) -> dict:
    """wrong: {pattern name: wrong value}. Options are shuffled; NONE stays last."""
    wrong = {k: v for k, v in wrong.items() if v != answer}
    opts = [(fmt(v, unit), k) for k, v in wrong.items()]
    if not none_correct:
        opts.append((fmt(answer, unit), None))
    opts = list(dict(opts).items())[:4]  # unique labels, at most 4 numeric options
    rng.shuffle(opts)
    labels = [o for o, _ in opts] + [NONE]
    correct_label = NONE if none_correct else fmt(answer, unit)
    assert correct_label in labels and len(set(labels)) == len(labels)
    return {
        "id": qid,
        "stem": stem,
        "options": labels,
        "correct": labels.index(correct_label),
        "answer": correct_label,
        "numeric_answer": str(answer),
        "points": points,
        "detail": detail,
        "takeaway": takeaway,
        "trap": ", ".join(wrong) if wrong else "",
        "ref": ref,
    }


# --------------------------------------------------------------------------- families
def stride_question(rng: Random, qid: str, points: int) -> dict:
    elem = rng.choice([4, 8])
    cols = rng.choice([256, 512, 1024])
    answer = F(elem * cols)  # bytes between consecutive elements of a column, row-major
    return make_question(
        rng, qid, points,
        stem=(f"A row-major array has {cols} columns of {elem}-byte elements. "
              f"A loop walks down one column. What is the stride between consecutive accesses, in bytes?"),
        answer=answer,
        wrong={"byte vs element stride": F(cols), "row-major vs column-major": F(elem), "off by one row": F(elem * (cols + 1))},
        unit="bytes",
        detail=f"Consecutive column elements are one row apart: {cols} elements × {elem} B = {answer} B.",
        takeaway="Stride in bytes = elements skipped × element size.",
        ref="L1|pages-on-strided-access",
    )


def shard_average_question(rng: Random, qid: str, points: int) -> dict:
    sizes = [rng.randint(2, 9) * 100 for _ in range(3)]
    means = [F(rng.randint(10, 60)) for _ in range(3)]
    answer = sum(n * m for n, m in zip(sizes, means)) / sum(sizes)
    return make_question(
        rng, qid, points,
        stem=(f"Three shards hold {sizes[0]}, {sizes[1]} and {sizes[2]} rows with local means "
              f"{means[0]}, {means[1]} and {means[2]}. What is the global mean?"),
        answer=answer,
        wrong={"averaging averages": sum(means) / 3, "forgetting the count": sum(means)},
        detail="Merge sums and counts: Σ nᵢ·meanᵢ / Σ nᵢ.",
        takeaway="An average is not algebraic on its own; carry (sum, count).",
        ref="L6|pages-on-partial-aggregates",
    )


FAMILIES = {"stride": stride_question, "shard_average": shard_average_question}


# --------------------------------------------------------------------------- driver
def build(blueprint: dict) -> list[dict]:
    exams = []
    for v_i, version in enumerate(blueprint["versions"]):
        rng = Random(blueprint["base_seed"] + v_i)
        sections = []
        for prob in blueprint["problems"]:
            fam = FAMILIES.get(prob.get("family", ""), None)
            qs = []
            for k, pts in enumerate(prob["points"]):
                gen = fam or rng.choice(list(FAMILIES.values()))
                qs.append(gen(rng, f"{prob['n']}.{chr(97 + k)}", pts))
            sections.append({"number": prob["n"], "title": prob["title"], "questions": qs})
        exams.append({"version": version, "sections": sections})
    # blueprint gate
    for e in exams:
        pts = sum(q["points"] for s in e["sections"] for q in s["questions"])
        n = sum(len(s["questions"]) for s in e["sections"])
        assert (n, pts) == (blueprint["totals"]["questions"], blueprint["totals"]["points"]), (e["version"], n, pts)
    return exams


if __name__ == "__main__":
    bp = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "exam_blueprint.json", encoding="utf-8"))
    out = sys.argv[2] if len(sys.argv) > 2 else "exams.json"
    json.dump(build(bp), open(out, "w", encoding="utf-8"), indent=1)
    print("wrote", out)

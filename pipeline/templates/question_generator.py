"""Parametric question generator skeleton.

One function per question family. Each draws its numbers from a seeded RNG, computes
the answer exactly (fractions, never floats) and builds every distractor from a named
misconception in the professor profile, so each wrong option is wrong for a reason.

    python question_generator.py exam_blueprint.json exams.json

The three families below are generic examples; replace them with your course's.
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
def rate_question(rng: Random, qid: str, points: int) -> dict:
    done = rng.choice([12, 18, 24, 30])
    took = rng.choice([3, 4, 6])
    later = rng.choice([5, 8, 10])
    answer = F(done, took) * later  # same rate, longer time
    return make_question(
        rng, qid, points,
        stem=(f"A process completes {done} items in {took} minutes at a steady rate. "
              f"How many items does it complete in {later} minutes?"),
        answer=answer,
        wrong={"inverted ratio": F(took, done) * later, "unscaled answer": F(done, took), "added instead of scaled": F(done + later)},
        unit="items",
        detail=f"Rate = {done}/{took} items per minute; × {later} minutes = {fmt(answer)} items.",
        takeaway="Find the rate first, then scale it.",
        ref="L1|<pages>",
    )


def weighted_average_question(rng: Random, qid: str, points: int) -> dict:
    sizes = [rng.randint(2, 9) * 10 for _ in range(3)]
    means = [F(rng.randint(10, 60)) for _ in range(3)]
    answer = sum(n * m for n, m in zip(sizes, means)) / sum(sizes)
    return make_question(
        rng, qid, points,
        stem=(f"Three groups of {sizes[0]}, {sizes[1]} and {sizes[2]} have means "
              f"{means[0]}, {means[1]} and {means[2]}. What is the mean of all of them together?"),
        answer=answer,
        wrong={"averaging averages": sum(means) / 3, "forgetting the count": sum(means)},
        detail="Merge sums and counts: Σ nᵢ·meanᵢ / Σ nᵢ.",
        takeaway="Carry (sum, count), not the averages.",
        ref="L2|<pages>",
    )


def true_false_question(rng: Random, qid: str, points: int) -> dict:
    """True/false: the statement is built from a misconception half the time, so it is false for a reason."""
    while True:
        sizes = [rng.randint(2, 9) * 10 for _ in range(3)]
        means = [F(rng.randint(10, 60)) for _ in range(3)]
        mean = sum(n * m for n, m in zip(sizes, means)) / sum(sizes)
        if means[0] != mean:  # otherwise the false version would be true
            break
    k = rng.choice([2, 3, 5])
    truth = rng.random() < 0.5
    who = "every group's size" if truth else "only the first group's size"
    return {
        "id": qid,
        "stem": (f"Groups of {sizes[0]}, {sizes[1]} and {sizes[2]} have means {means[0]}, {means[1]} and {means[2]}. "
                 f"True or false: multiplying {who} by {k} leaves the combined mean unchanged."),
        "options": ["True", "False"],
        "correct": 0 if truth else 1,
        "answer": "True" if truth else "False",
        "numeric_answer": "",
        "points": points,
        "detail": ("Scaling every count by the same factor cancels in Σ nᵢ·meanᵢ / Σ nᵢ." if truth else
                   "Scaling one group's count shifts the weights toward that group's mean, so the combined mean moves."),
        "takeaway": "The combined mean depends on the counts' proportions, not their totals.",
        "trap": "" if truth else "treating the counts as irrelevant",
        "ref": "L2|<pages>",
    }


FAMILIES = {"rate": rate_question, "weighted_average": weighted_average_question, "true_false": true_false_question}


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

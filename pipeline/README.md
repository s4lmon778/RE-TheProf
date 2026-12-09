# Pipeline templates

Start with [`../AGENTS.md`](../AGENTS.md): hand it to your coding agent (Claude Code, Codex, Cursor, …) inside a folder that holds your course materials, and it walks through the eight phases.

| Template | Phase | What it is |
|---|---|---|
| [`course_catalog.json`](templates/course_catalog.json) | 1 Gather | One entry per source file: URL, SHA-256, category. `private` files are never quoted. |
| [`prof_profile.md`](templates/prof_profile.md) | 3 Model | The evidence-based structural model of the exams, with the distractor catalogue. |
| [`exam_blueprint.json`](templates/exam_blueprint.json) | 4 Blueprint | Problems, point weights, lecture areas, distractor patterns, seeds. |
| [`question_generator.py`](templates/question_generator.py) | 5 Generate | Runnable skeleton: seeded, exact, distractors from named misconceptions. `python question_generator.py exam_blueprint.json exams.json` |
| [`exam_template.tex`](templates/exam_template.tex) | 6 Typeset | Minimal bubble-exam LaTeX layout to adapt to the real exam's look. |
| [`audit_checklist.md`](templates/audit_checklist.md) | 7 Audit | Grounding, exact arithmetic, key consistency, layout and privacy checks. |

The DSC102 run that produced the showcase used this structure: a 9-problem, 51-question, 92-point blueprint, three versions, 153 generated questions, 272 grounded answers and 95 exact numeric checks, all passing before anything was printed.

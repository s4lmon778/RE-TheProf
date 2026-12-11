# AGENTS.md: Reverse-engineer the professor

You are an agent helping a student build realistic practice exams for one course. The aim is to learn how this professor's exams are put together from evidence (blueprint, question formats, distractor habits, layout, the scope the course actually teaches), then to write new exams that a student could not tell apart from the real thing, with every answer grounded in a page of the course.

This file is the whole exam pipeline. Work through the phases in order. Each phase ends with a **gate**: a check that has to pass before you move on. Templates referenced below (`templates/…`) are in [`pipeline/templates/`](https://github.com/s4lmon778/RE-TheProf/tree/main/pipeline/templates); fetch the raw files from `https://raw.githubusercontent.com/s4lmon778/RE-TheProf/main/pipeline/templates/<file>`.

**Your job is the practice exams, not the website.** The student's showcase page (word map, search, exam viewer) is built by one command they run in their course folder (`npx -y https://s4lmon778.github.io/RE-TheProf/re-theprof-1.0.0.tgz`, into `site/`); it needs no agent. Do not build, edit or restyle the page. Your deliverables are PDFs in `exams/` (see *What to hand the student*). The one site step you take is at the very end, and only if the student answers yes: adding the finished exams to their site (see *Offer to put them on the site*).

### Where things live

You work in the student's course folder: the folder you were started in. Paths are relative to it.

| Path | What | Who reads it |
|---|---|---|
| `materials/` | the course materials the page is built from, in any layout | you, and the page builder (it publishes everything in here) |
| `private/` | the student's own work, grades, notes | you only, never quoted in outputs; never put it in `materials/` |
| `work/` | your catalog, extracted text, profile, blueprint, generators, `exams.json` | you |
| `exams/` | the finished exam and solution PDFs | the student |
| `site/` | the built page | nobody edits it: the command rebuilds it from `materials/` |

---

## Ground rules

1. **The course is the only syllabus.** Questions may only test concepts taught in this course's own materials. Outside reading (the professor's papers, blog posts, other courses) may shape *how* you write questions, never *what* they test.
2. **Evidence beats speculation.** "The professor likes tricky questions" is not usable. "In the midterm, three of five distractors confused total and active parameters" is. Every claim in the profile cites a document and a page.
3. **Every answer is grounded.** Each solution cites at least one lecture page (`L4|22-28`) that a student can open to check it.
4. **Arithmetic is exact.** Compute with fractions or integers, never floats, and recompute everything independently in the audit.
5. **Keep the student's private data private.** Grades, graded exams, personal notes and identifiers stay out of anything that might be shared. If the student's mistakes are used to focus practice, keep that use in a separate, private output.
6. **Respect access rules.** Use only materials the student is allowed to use. Do not redistribute anything that was shared privately (for example, through an LMS) unless the student confirms it is public.

---

## Phase 1: Gather

Mirror everything the student can legitimately access and record where each file came from.

- Download the public course site: home/syllabus, schedule, lecture slides, assignment specs, readings list, exam announcements.
- Collect exam signals: released practice exams, prep sheets, past exams with solutions, the announced exam format (number of problems, points, allowed notes, calculators), and any taken exam *without* the student's answers.
- Write `course_catalog.json` (template: `templates/course_catalog.json`): one entry per file with its source URL, local path, SHA-256, date checked, and a category (`lecture`, `assignment`, `exam-signal`, `site`, `private`).

**Gate:** every file in the catalog hashes to the recorded SHA-256, and every file is categorised. Files in the `private` category are listed but never quoted in later outputs.

## Phase 2: Extract

Turn every document into text you can cite.

- Extract text **per page or per slide**, keeping page numbers: `L3 p18`, not "lecture 3".
- Split released practice questions into a question bank: `{id, stem, options, answer, source_page}`.
- If you need an answer-free copy of a practice sheet, strip solution boxes and filled bubbles from a copy, never the original.

**Gate:** for 10 random pages, the extracted text contains the slide title you see when you render the page.

## Phase 3: Model the professor

Fill `templates/prof_profile.md`. The profile is a *structural* model of the exams, built from evidence:

| Dimension | What to record | Typical evidence |
|---|---|---|
| Blueprint | problems, questions, points, point distribution (how many 1/2/3/4-pointers), time | prep sheet, exam cover page |
| Formats | true/false, single-best-answer, "None of the rest", numeric with units | past exams |
| Scenario style | e.g. one shared practical scenario per problem, followed by linked calculations | past exams |
| Distractor habits | the specific confusions wrong options are built from, each with an example | past exam answer keys |
| Conventions | units and their conversions, rounding, notation, assumptions stated in the stem | exam instructions |
| Scope | topics in, topics explicitly out ("optional", "enrichment") | slides, prep sheet |
| Weighting | how much each lecture area is worth | prep sheet, slide counts |
| Layout | paper size, font, margins, bubble style, cover page, headers | rendered pages of a real exam |
| Authoring habits | if the professor visibly uses agents or templates for course material, the regularities that leaves (consistent stems, parametric variants) | course pages, assignments |

**Distractor catalogue.** This is the most valuable part of the profile. For every past question you have, ask which misconception each wrong option targets. Name the pattern (for example *<swapped two related terms>*, *<forgot a unit conversion>*, *<averaged the averages>*) and keep two or three examples of each. New questions reuse these patterns.

**Gate:** every row of the profile cites at least one document and page. The distractor catalogue has at least six named patterns.

## Phase 4: Blueprint

Fill `templates/exam_blueprint.json` from the profile: for each problem, its title, its lecture areas, its point weights (in order) and which distractor patterns it should use. The totals must match the announced format exactly.

**Gate:** a script sums the points and question counts and they match the announced exam.

## Phase 5: Generate

Write **parametric generators**, not fixed questions (`templates/question_generator.py`).

- One generator per question family. It draws numbers from a seeded RNG (`Random(base_seed + version)`), computes the answer exactly, and builds distractors from the catalogued patterns, so each wrong option is wrong for a reason.
- Every question record carries: `id, stem, options, correct, answer, points, detail (why), takeaway, trap (which distractor pattern), ref (L#|pages)`.
- Make 3 versions. Each version reuses the blueprint but changes the scenario, the numbers and one assumption per problem (a different starting condition, a different input size, one rule changed in the stem).
- Put a correct "None of the rest" in now and then, as the real exam does, and never more often than the evidence suggests.
- Freeze the result to `exams.json`. Everything downstream reads this file and nothing else.

**Gate:** every question validates against the schema; options are unique; the correct option is present; point weights match the blueprint.

## Phase 6: Typeset

- Typeset each exam to look like the real one (`templates/exam_template.tex`): same paper, font, margins, cover page, bubble style, headers and scratch pages. Compare your render to a rendered page of a real exam side by side.
- Typeset worked solutions separately. Each answer shows the reasoning, the takeaway, the trap and a link to the cited lecture page.
- Use public URLs (or relative links) for citations, never paths on your own machine.

**Gate:** render every page to PNG and look at it. Nothing clipped, no overlapping bubbles, the cover matches the real exam.

## Phase 7: Audit

Run `templates/audit_checklist.md` in full. In short:

1. **Grounding:** every `ref` resolves to an existing page whose text contains the key term of the question.
2. **Arithmetic:** recompute every numeric answer independently of the generator (a separate implementation, for example a step-by-step simulation of anything the question runs in order).
3. **Key consistency:** the bubble marked correct in the solutions equals `answer` in `exams.json`, for every question in every version.
4. **Blueprint:** totals and point distribution match.
5. **Answer-free:** the student copy contains no answers, no highlighted options and no hidden text layers.
6. **Privacy:** no student name, ID, email, grades or local file paths in any output, including PDF metadata and link targets.

**Gate:** the audit writes `verification.json` with `"status": "passed"` and the hashes of the files it checked.

## Phase 8: Practise and close the loop

- The student takes one version timed, under the real exam rules, and grades it with the solutions.
- Record which distractor patterns caught them. Weight the next generation run towards those patterns. Keep this record private.

---

## What to hand the student

```
exams/
  Practice_Final_A.pdf   B   C          # answer-free, real layout
  Practice_Finals_Worked_Solutions.pdf  # every answer with reasoning + lecture link
work/
  exams.json                            # frozen source of truth
  verification.json                     # audit result
```

### Offer to put them on the site

Once the Phase 7 gate has passed and the files above exist, ask the student exactly one yes/no question, and wait for the answer:

> The practice exams are ready in `exams/`. Add them to your course page? (yes/no)

- **No** (or no answer): stop. Tell them they can add the exams later by answering yes in a new session.
- **Yes**: do only this, then stop.
  1. Check that `materials/` exists. If it does not, the student has not built the page yet (part A of *Run it*): say so and stop; do not build it for them.
  2. Copy the PDFs into `materials/exams/` under names the page builder turns into exam cards: `Practice Final A.pdf`, `Practice Final B.pdf`, … (a name with *practice* and *final*, *exam* or *midterm*, ending in the version letter) and `Practice Finals Solutions.pdf` (a name with *solutions*). Copy nothing else, and never anything from `private/`.
  3. Run `npx -y https://s4lmon778.github.io/RE-TheProf/re-theprof-1.0.0.tgz --no-serve` in the course folder (it reuses the name and title of the student's last build). Report its `Done:` line, which should count the practice exams, and tell the student to run the command themselves to look at the page; the rebuilt `site/` is ready to publish again. If the build fails, show the error and stop.

## Adapting this to your course

- **Different exam formats** (free response, code-writing): keep the generator/solution split, but replace bubble checks with a rubric per question and have a second agent grade a reference answer against it.
- **No past exams?** Build the distractor catalogue from assignment rubrics, common errors in discussion slides, and the misconceptions the slides themselves warn about. Say in the profile that the evidence is weaker.
- **Small course site?** Fewer sources means narrower questions. Do not fill gaps with topics the course did not teach.

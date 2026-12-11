# Audit checklist

Run every item for every version. Write the results to `verification.json`.

## Grounding
- [ ] Every question has a `ref` like `L4|22-28`.
- [ ] Every referenced page exists in the extracted text.
- [ ] The referenced pages contain the question's key term (automatic search, then spot-check 10 by eye).

## Correctness
- [ ] Every numeric answer recomputed by an independent implementation (not the generator's function).
- [ ] Anything that runs in order (a schedule, a sequence of states) checked by simulating it step by step.
- [ ] Exactly one option is correct; options are unique; "None of the rest" is correct only when no listed value is.

## Consistency
- [ ] Answer key in the solutions PDF == `answer` in `exams.json`.
- [ ] Point weights and question counts match `exam_blueprint.json` and the announced format.
- [ ] `exams.json` hash unchanged since generation.

## Presentation
- [ ] Every page rendered to PNG and inspected: nothing clipped, bubbles aligned, cover correct.
- [ ] Student copy is answer-free (no marked bubbles, no hidden text, no solution boxes).

## Privacy
- [ ] No student name, ID, email or grades anywhere (text, PDF metadata, XMP, link targets).
- [ ] No local file paths (Windows user folders, `/home/...`, `file://` links).
- [ ] Nothing from the `private` catalog category is quoted.

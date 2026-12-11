# Sample course

A placeholder course: three lectures and one assignment that only mark where your own material goes,
plus a placeholder concept list. Build it once to see the site work, then replace everything:

    cp -r examples/sample-course my-course
    npm run course            # builds your page into my-site/
    npm run course:preview    # then open http://localhost:4173/

In `my-course/course.json`, replace the placeholders:

| Key | Placeholder | Put in |
|---|---|---|
| `course`, `term`, `school` | `COURSE 101`, `TERM`, `Your University` | your course code, term and school; they go into every title |
| `suggest` | searches for the placeholder concepts | a few searches a classmate would try first (or `[]` to pick them automatically) |
| `vocab` | `vocab.txt` with placeholder concepts | your own concept list, or delete the line to let the builder choose |
| `figure`, `figure_label` | none, `The Prof` | an image for the word map to take the shape of, and its name on the switch |

Then replace `my-course/materials/` with your own files, in folders named `lectures`, `assignments`,
`pages`, `readings` or `notes`, and run `npm run course` again.

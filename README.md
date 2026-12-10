# RE-TheProf

**Reverse-engineer the professor.** An agent pipeline that learns how a professor writes exams from the course's own materials (blueprint, formats, distractor habits, layout) and writes realistic practice exams with every answer tied to a slide.

- **Site:** https://s4lmon778.github.io/RE-TheProf/
- **Showcase, RE-TheDoraemonMan:** https://s4lmon778.github.io/RE-TheProf/doraemon/ — DSC102 (UCSD, Fall 2026): 195 course concepts set in the shape of the professor (or Doraemon), a search engine over the whole course, and the three generated practice finals with worked solutions.

## Run it yourself

Two parts, and only the second needs an agent.

**A. Build your course site (no agent).** Needs Node 20+ and Python 3.10+.

```sh
git clone https://github.com/s4lmon778/RE-TheProf && cd RE-TheProf
npm ci
pip install -r requirements.txt
cp -r examples/sample-course my-course   # then put your files in my-course/materials/<lectures|assignments|pages|readings|notes>/
npm run course                           # extract, concepts, optional figure, search index, check
npm run dev                              # open http://localhost:5173/RE-TheProf/course/
```

Edit `my-course/course.json` for the course and term (`"course": "DSC102", "term": "FA2026"` puts "DSC102 FA2026" in every title), an optional image for the word map (`"figure"`; without one it is a plain word cloud), an `"ignore"` list or a `vocab.txt` for the concepts, and the exams to show. Two more optional keys shape the search: `"exclude"` (glob patterns under `materials/` that are never indexed, e.g. `"readings/*"`) and `"search_default"` (the categories it starts with, e.g. `["lectures", "exams"]`). Visitors can still pick categories, or single documents under **Sources**, on the page. Each exam card shows a preview of the PDF's first two pages, rendered at build time (`"preview_pages": [1, 3]` on an exam picks other pages). The same inputs always give the same site. `my-course/` and `public/course-data/` are git-ignored.

**B. Generate practice exams (agent, optional).** Open any coding agent (Claude Code, Codex, Cursor…) in the repo and point it at [`AGENTS.md`](AGENTS.md). It writes a professor profile (review it), then exams and worked solutions into `my-course/exams/`. When they pass their audit it asks one yes/no question: add them to your part-A site? On yes it lists them in `course.json` and runs `npm run course` for you, touching nothing else. Templates for every phase are in [`pipeline/templates`](pipeline/templates).

## How the showcase is built

| Path | What |
|---|---|
| `content-manifest.json` | The allowlist. Only files listed here are published, each verified by SHA-256 against the public course site's hashes. |
| `tools/ingest.py` | Copies allowlisted files into `public/`; scrubs the generated PDFs (local links → hosted lecture pages, metadata reset). |
| `tools/privacy_check.py` | The privacy gate. Scans every built file (PDF text, metadata, link targets, zip members) and every tracked repo file; CI refuses to deploy on any finding. |
| `tools/extract.py`, `concepts.py`, `vocab.txt` | Page-level text chunks for search; the curated course vocabulary for the word map. |
| `tools/shapes.py`, `tools/embed.mjs` | The two figures the words form; MiniLM embeddings for semantic search. |
| `src/wordmap/` | three.js instanced word map: per-letter colour sampled from the figure, curl-noise morph, magnifier lens. |
| `src/search/` | MiniSearch keyword search + in-browser semantic search (transformers.js). |

```
npm install
npm run dev          # http://localhost:5173/RE-TheProf/
npm run build && npm run privacy
```

## Credits and rights

- Course materials under `public/materials/` belong to their authors and are mirrored unmodified from the public DSC102 course site. The practice finals are agent-generated and unofficial. Not affiliated with UC San Diego.
- The word-map rendering follows the teardown kit's live-page rules and reuses its shader warm-up (`src/wordmap/kit/warm.js`, from [whaleyxbt/claude-motion](https://github.com/whaleyxbt/claude-motion), MIT).
- Doraemon is a character © Fujiko Pro. The word map traces a piece of Doraemon artwork as a non-commercial fan tribute in a student project; no rights are claimed.
- Code in this repository (outside `public/materials/` and `public/exams/`) is MIT licensed.

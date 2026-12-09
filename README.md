# RE-TheProf

**Reverse-engineer the professor.** An agent pipeline that learns how a professor writes exams from the course's own materials (blueprint, formats, distractor habits, layout) and writes realistic practice exams with every answer tied to a slide.

- **Site:** https://s4lmon778.github.io/RE-TheProf/
- **Showcase, RE-TheDoraemonMan:** https://s4lmon778.github.io/RE-TheProf/doraemon/ — DSC102 (UCSD, Fall 2026): 195 course concepts set in the shape of the professor (or Doraemon), a search engine over the whole course, and the three generated practice finals with worked solutions.

## Use the pipeline

1. Clone this repo and put the course materials you're allowed to use in `course/` (your own graded work goes in `course/private/`).
2. Open your coding agent (Claude Code, Codex, Cursor…) in the repo and point it at [`AGENTS.md`](AGENTS.md).
3. Review the professor profile it writes in phase 3, then let it run the remaining phases on their gates.

Templates for every phase are in [`pipeline/templates`](pipeline/templates).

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

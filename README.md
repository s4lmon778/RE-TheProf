<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/logo-light.svg">
  <img src="public/logo.svg" width="84" alt="RE-TheProf logo">
</picture>

# RE-TheProf

**Reverse-engineer the professor.**<br>
An agent pipeline that learns how a professor writes exams from the course's own materials,<br>
then writes new practice exams with every answer tied to the slide it comes from.

[**Website**](https://s4lmon778.github.io/RE-TheProf/) &nbsp;·&nbsp; [**Live showcase**](https://s4lmon778.github.io/RE-TheProf/doraemon/) &nbsp;·&nbsp; [**AGENTS.md**](AGENTS.md)

[![Deploy](https://github.com/s4lmon778/RE-TheProf/actions/workflows/pages.yml/badge.svg)](https://github.com/s4lmon778/RE-TheProf/actions/workflows/pages.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-14223b)

<a href="https://s4lmon778.github.io/RE-TheProf/doraemon/"><img src=".github/readme/showcase.jpg" alt="RE-TheDoraemonMan: 195 DSC102 concepts set in the shape of Doraemon" width="100%"></a>

<table>
  <tr>
    <td width="33%"><img src=".github/readme/search.jpg" alt="Search over the whole course"></td>
    <td width="33%"><img src=".github/readme/exams.jpg" alt="Three generated practice finals"></td>
    <td width="33%"><img src=".github/readme/pipeline.jpg" alt="The eight-phase pipeline"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Search</b> every slide, spec and page</sub></td>
    <td align="center"><sub><b>Three finals</b> in the professor's style</sub></td>
    <td align="center"><sub><b>Eight phases</b>, each ending in a gate</sub></td>
  </tr>
</table>

</div>

## Make one for your course

You need [Node](https://nodejs.org) 22 or newer. Nothing to clone or install.

**1. Put your course in one folder.** Make a folder anywhere with a `materials` folder inside it, and drop in everything you're allowed to use: slides, assignments, saved course pages, readings, notes, notebooks. Any names, any subfolders.

```
my-course/
  materials/
    L1-Intro.pdf
    hw/HW1.pdf
    syllabus.html
    ...
```

**2. Run one command in that folder.**

```sh
npx -y https://s4lmon778.github.io/RE-TheProf/re-theprof-1.0.0.tgz
```

It sorts your files, picks the concepts for the word map, indexes every page for search, builds the page into `site/` and opens it in your browser. Added files? Run the same command again.

| Option | What it does |
|---|---|
| `--name "COURSE 101 Fall 2026"` | the course name in every title (default: the folder's name) |
| `--prof Smith` | calls the page RE-TheSmith (default: RE-TheProf) |
| `--no-open` | serve the page without opening the browser |
| `--no-serve` | only build `site/` |
| `--port 8080` | where to serve it (default 4173, or the next free port) |

`--name` and `--prof` are remembered for the next run.

**3. Publish `site/`.** It's a plain folder of static files that works at any address. For GitHub Pages, push it to a new repository and turn on Settings → Pages → Deploy from a branch → `main`, `/ (root)`:

```sh
cd site
git init -b main && git add -A && git commit -m "Course page"
git remote add origin https://github.com/YOU/REPO.git
git push -u origin main
```

Only publish materials you're allowed to share.

### How your files are sorted

By name first, then by the folders they're in:

| Name or folder contains | Goes to |
|---|---|
| `lecture`, `slides`, `L3`, `week 2` | Lectures |
| `hw`, `assignment`, `project`, `lab`, `pset` | Assignments |
| `syllabus`, `schedule`, or a saved `.html` page | Course site |
| `reading`, `paper`, `chapter` | Readings |
| `notes`, or a `.md`, `.txt`, `.ipynb` file | Notes |
| `exam`, `final`, `midterm`, `quiz` | Exams |
| `solutions`, `key` (for an exam) | Exams (solutions) |

A PDF whose name gives no hint is sorted by its shape: slide decks go to Lectures, the rest to Readings. Practice exams get their own cards at the bottom of the page when their names include *practice* and *exam*, *final* or *midterm* (`Practice Final A.pdf`); their answers go in a file with *solutions* in its name.

## Generate practice exams (optional)

Start any coding agent (Claude Code, Codex, Cursor) in your course folder and give it this prompt:

```
Read https://s4lmon778.github.io/RE-TheProf/AGENTS.md and follow it. Run phases 1–3 on materials/ and show me the professor profile before generating anything.
```

Check the professor profile it shows you, then let it finish. Phases 4–7 run on their gates and leave answer-free exams plus worked solutions in `exams/`. At the end it asks whether to add them to your page: say yes, and it copies them into `materials/exams/` and rebuilds the page. The templates for every phase are in [`pipeline/templates/`](pipeline/templates).

## What's in this repo

| Path | What |
|---|---|
| `index.html`, `src/docs/` | the [website](https://s4lmon778.github.io/RE-TheProf/): the pipeline and how to run it |
| `doraemon/`, `src/` | the showcase page: word map (three.js), search, exam viewer |
| `public/` | the DSC102 materials, practice finals and word-map data behind the showcase |
| `builder/` | the one-line command: `cli.mjs`, the build steps in `lib/`, and the page it fills in (`page/`) |
| `AGENTS.md`, `pipeline/` | the exam pipeline for agents, and its templates |
| `tools/` | the privacy gate and the script that packs the command |

## Working on it

```sh
npm ci
npm run dev             # the website and showcase at http://localhost:5173/RE-TheProf/
npm run build           # the site into dist/
npm run builder:pack    # the command's package into dist/re-theprof-<version>.tgz
pip install pymupdf && npm run privacy   # the privacy gate over dist/
```

To try the command from your checkout, run `npm run builder:pack`, then `npm install` in `builder/` and `node <path-to-repo>/builder/cli.mjs` in a course folder. Every push to `main` builds both, runs the privacy gate and deploys to GitHub Pages. To release a new version of the command, raise `version` in `builder/package.json` and update the URL everywhere it's shown (the pack script refuses to build until they match): npx caches by URL, so a new version needs a new URL.

<sub>Course materials in `public/materials/` belong to their authors, mirrored from the public DSC102 course site; the practice finals are agent-generated and unofficial. Not affiliated with UC San Diego. Doraemon © Fujiko Pro, traced as a non-commercial fan tribute. Shader warm-up from [whaleyxbt/claude-motion](https://github.com/whaleyxbt/claude-motion) (MIT). Code outside `public/materials/` and `public/exams/` is [MIT](LICENSE).</sub>

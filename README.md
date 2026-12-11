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

The page runs on your own computer. You need [Node](https://nodejs.org) 22.13 or newer; nothing to clone or install.

**1. Put your files in a folder.** Make a folder for your course. Inside it, make a folder called `materials` and put your course files there: slides, homework, readings, notes, saved web pages. Folders inside it are fine.

```
my-course/
  materials/
    Lecture 1.pdf
    HW1.pdf
    syllabus.html
```

**2. Run this in your course folder.**

```sh
npx -y https://s4lmon778.github.io/RE-TheProf/re-theprof-1.2.1.tgz
```

The first run takes a minute or two.

**3. Your page opens** in your browser at `localhost:4173`. Keep the terminal open while you use it, and press Ctrl+C to stop. To open it again, or after adding files, run the same command: it only rebuilds when your files changed.

**Names.** The page takes its course name from your files: the course code, plus the term only if your files state one. To choose it yourself, put `--name "CSE 150A"` after the command. `--prof Smith` calls the page RE-TheSmith. Both are remembered. `--help` lists the other options.

**Files sort themselves** by their names and folders: *lecture* and *slides* go to Lectures, *hw* and *assignment* to Assignments, *syllabus* and saved web pages to Course site, *reading* to Readings, *notes* to Notes, *exam*, *final*, *midterm* and *Test 1* to Exams. A file with *practice* in its name, like `Practice Final A.pdf`, gets its own card on the page; put its answers in a file with *solutions* in the name.

## Make practice exams (optional)

Open an AI agent (Claude Code, Codex or Cursor) in your course folder and paste:

```
Read https://s4lmon778.github.io/RE-TheProf/AGENTS.md and follow it. Start with phases 1–3 on materials/ and show me the professor profile first.
```

The profile describes how your professor writes exams. If it looks right, let the agent go on: it writes practice exams and answer keys into an `exams` folder, then asks whether to add them to your page. The templates for every phase are in [`pipeline/templates/`](pipeline/templates).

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

To try the command from your checkout, run `npm run builder:pack`, then `npm install` in `builder/` and `node <path-to-repo>/builder/cli.mjs` in a course folder. Every push to `main` builds both, runs the privacy gate and deploys this repo's website to GitHub Pages. To release a new version of the command, raise `version` in `builder/package.json` and update the URL everywhere it's shown (the pack script refuses to build until they match): npx caches by URL, so a new version needs a new URL.

<sub>Course materials in `public/materials/` belong to their authors, mirrored from the public DSC102 course site; the practice finals are agent-generated and unofficial. Not affiliated with UC San Diego. Doraemon © Fujiko Pro, traced as a non-commercial fan tribute. Shader warm-up from [whaleyxbt/claude-motion](https://github.com/whaleyxbt/claude-motion) (MIT). Code outside `public/materials/` and `public/exams/` is [MIT](LICENSE).</sub>

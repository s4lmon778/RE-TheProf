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

## Quick start

Put your course files in a `materials/` folder (any names, any subfolders), then run one command next to it. Needs Node 22+; nothing to clone.

```sh
npx -y https://s4lmon778.github.io/RE-TheProf/re-theprof-1.0.0.tgz
```

It sorts the files, builds your own showcase page into `site/` (a static folder you can host anywhere) and opens it. Add `--name "COURSE 101 Fall 2026" --prof Smith` to name it. No agent needed. To generate exams, point any coding agent at [`AGENTS.md`](https://s4lmon778.github.io/RE-TheProf/AGENTS.md). The full guide is on the [website](https://s4lmon778.github.io/RE-TheProf/#run).

<sub>Course materials in `public/materials/` belong to their authors, mirrored from the public DSC102 course site; the practice finals are agent-generated and unofficial. Not affiliated with UC San Diego. Doraemon © Fujiko Pro, traced as a non-commercial fan tribute. Shader warm-up from [whaleyxbt/claude-motion](https://github.com/whaleyxbt/claude-motion) (MIT). Code outside `public/materials/` and `public/exams/` is [MIT](LICENSE).</sub>

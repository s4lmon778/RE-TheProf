#!/usr/bin/env node
// RE-TheProf: your course as one showcase page.
//   1. In any folder, put your course files in materials/ (any mix, any subfolders).
//   2. Run this there. It sorts the files, builds site/ and opens it in your browser.
import {existsSync, mkdirSync, readdirSync, readFileSync} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {openBrowser, serve} from './lib/serve.mjs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const HELP = `RE-TheProf ${pkg.version}: your course as one showcase page

Usage (in your course folder, next to a materials/ folder):
  npx -y ${pkg.homepage}re-theprof-${pkg.version}.tgz [options]

Options:
  --name "COURSE 101 Fall 2026"   the course, as it appears in every title (default: the folder's name)
  --prof NAME                     the page title becomes RE-The<NAME> (default: Prof)
                                  both are remembered for the next run
  --no-open                       build and serve, but do not open the browser
  --no-serve                      only build site/
  --port N                        where to serve it (default 4173)
  -h, --help                      this help

Put your course files in materials/: PDFs, HTML pages, Markdown, text or notebooks, in any
subfolders. The build sorts them into lectures, assignments, course pages, readings, notes and
exams by their names and content. Practice exams (a name with "practice" and "exam"/"final"/
"midterm") also get cards at the bottom of the page. The page is written to site/: a static
folder you can put on GitHub Pages or any other host.`;

const args = process.argv.slice(2);
const opt = {serve: true, open: true, port: 4173};
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const val = () => {
    const v = a.includes('=') ? a.slice(a.indexOf('=') + 1) : args[++i];
    if (v == null || v.startsWith('--')) fail(`${a.split('=')[0]} needs a value`);
    return v;
  };
  if (a === '-h' || a === '--help') {
    console.log(HELP);
    process.exit(0);
  } else if (a === '-v' || a === '--version') {
    console.log(pkg.version);
    process.exit(0);
  } else if (a.startsWith('--name')) opt.name = val().trim();
  else if (a.startsWith('--prof')) opt.prof = val().trim().replace(/^RE-?The/i, '');
  else if (a.startsWith('--port')) opt.port = Number(val()) || 4173;
  else if (a === '--no-serve') opt.serve = false;
  else if (a === '--no-open') opt.open = false;
  else fail(`Unknown option ${a}. Run with --help to see the options.`);
}

function fail(msg) {
  console.error(`\n${msg}\n`);
  process.exit(1);
}

const here = process.cwd();
const materials = join(here, 'materials');
const out = join(here, 'site');
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) fail(`RE-TheProf needs Node 22.13 or newer (this is ${process.versions.node}). Get it from https://nodejs.org`);

const MARK = '.re-theprof'; // the same marker lib/build.mjs writes

if (!existsSync(materials)) {
  mkdirSync(materials);
  console.log(`
Made a materials/ folder here:
  ${materials}

Put your course files in it (PDF slides, assignments, saved course pages, readings, notes,
notebooks; subfolders are fine), then run the same command again.`);
  process.exit(0);
}
if (existsSync(out) && !existsSync(join(out, MARK)) && readdirSync(out).length)
  fail(`There is already a site/ folder here that RE-TheProf did not make:\n  ${out}\nMove or rename it, then run again (RE-TheProf replaces site/ on every run).`);

let last = {};
try {
  last = JSON.parse(readFileSync(join(out, MARK), 'utf8')); // the options of the last run
} catch {}
const name = opt.name || last.name || basename(resolve(here)).replace(/[-_]+/g, ' ').trim() || 'My course';
const prof = (opt.prof || last.prof || 'Prof').replace(/\s+/g, '');
console.log(`RE-TheProf ${pkg.version} · building RE-The${prof} for ${name}`);
let r;
try {
  const {build} = await import('./lib/build.mjs'); // after the Node check: the PDF reader needs Node 22.13+
  r = await build({materials, out, name, prof});
} catch (err) {
  fail(err.message || String(err));
}
console.log(`
Done: ${r.files} files, ${r.chunks} passages, ${r.concepts} concepts${r.exams ? `, ${r.exams} practice exams` : ''}.
Your page is in site/ (${r.mb.toFixed(1)} MB): ${out}`);
if (!opt.serve) {
  console.log('Publish it by putting the site/ folder on any static host (GitHub Pages: see the RE-TheProf guide).');
  process.exit(0);
}
const {url} = await serve(out, opt.port);
console.log(`
Open ${url} to see it${opt.open ? ' (opening your browser)' : ''}. Press Ctrl+C to stop.
To publish it, put the site/ folder on any static host: ${pkg.homepage}#run`);
if (opt.open) openBrowser(url);

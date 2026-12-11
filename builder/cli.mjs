#!/usr/bin/env node
// RE-TheProf: your course as one showcase page, on your own computer.
//   1. In any folder, put your course files in materials/ (any mix, any subfolders).
//   2. Run this there. It sorts the files, builds the page into site/ and opens it at localhost.
//   Run it again: it rebuilds only when materials/ changed, otherwise it just opens the page.
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {basename, join, resolve} from 'node:path';
import {openBrowser, serve} from './lib/serve.mjs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const HELP = `RE-TheProf ${pkg.version}: your course as one showcase page

Run it in your course folder, next to a folder called materials/ with your course files in it
(slides, homework, readings, notes, saved web pages; folders inside are fine):

  npx -y ${pkg.homepage}re-theprof-${pkg.version}.tgz

It sorts the files, makes the page and opens it in your browser. Run it again to reopen the
page; it rebuilds only when your files changed.

Options:
  --name "CSE 150A"             your course name in the titles (default: the course code and term
                                your files print, else the folder's name)
  --prof Smith                  call the page RE-TheSmith (default: RE-TheProf)
                                both are remembered, so you only give them once
  --rebuild                     build again even if nothing changed
  --no-open                     don't open the browser (the page is still at localhost)
  --no-serve                    only build the page, don't open it
  --port 8080                   use another port (default 4173, or the next free one)
  -h, --help                    this help`;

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
  else if (a === '--rebuild') opt.rebuild = true;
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
Made a folder called materials here:
  ${materials}

Put your course files in it (slides, homework, readings, notes, saved web pages; folders
inside are fine), then run the same command again.`);
  process.exit(0);
}
if (existsSync(out) && !existsSync(join(out, MARK)) && readdirSync(out).length)
  fail(`There's already a folder called site here that RE-TheProf didn't make:\n  ${out}\nRename or move it, then run again. (RE-TheProf keeps your page in site/.)`);

let last = {};
try {
  last = JSON.parse(readFileSync(join(out, MARK), 'utf8')); // the options of the last run
} catch {}
// a name the student gave (now or last time); without one the build reads it from the files
const name = opt.name || last.name || null;
const folder = basename(resolve(here));
const prof = (opt.prof || last.prof || 'Prof').replace(/\s+/g, '');
const B = await import('./lib/build.mjs'); // after the Node check: the PDF reader needs Node 22.13+

// what the page was built from: same files, same names, same version -> nothing to rebuild
const fingerprint = () => {
  const h = createHash('sha256').update(JSON.stringify([pkg.version, name ?? '(from the files)', prof]));
  for (const f of B.listFiles(materials)) {
    const st = statSync(join(materials, ...f.split('/')));
    h.update(`\n${f}\t${st.size}\t${Math.round(st.mtimeMs)}`);
  }
  return h.digest('hex');
};
const fp = fingerprint();
const fresh = !opt.rebuild && last.fp === fp && existsSync(join(out, 'index.html'));

if (fresh) {
  console.log(`RE-TheProf ${pkg.version} · RE-The${prof} · ${name || last.shown || folder}\nNothing changed since last time, so here is your page as it is. (Add --rebuild to build it again.)`);
} else {
  console.log(`RE-TheProf ${pkg.version} · making RE-The${prof}${name ? ` for ${name}` : ''}`);
  let r;
  try {
    r = await B.build({materials, out, name, folder, prof});
  } catch (err) {
    fail(err.message || String(err));
  }
  // remember what it was built from, only once the build is complete
  writeFileSync(join(out, MARK), JSON.stringify({note: 'Made by RE-TheProf; rebuilt when materials/ changes.', name, shown: r.name, prof, fp}) + '\n');
  console.log(`\nDone: ${r.files} files, ${r.chunks} passages, ${r.concepts} concepts${r.exams ? `, ${r.exams} practice exams` : ''}.`);
}
if (!opt.serve) {
  console.log('Run the command without --no-serve to open the page.');
  process.exit(0);
}
const {url} = await serve(out, opt.port);
console.log(`
Your page: ${url}${opt.open ? '   (opening it in your browser)' : ''}
Keep this window open while you use it. Press Ctrl+C to stop.
To open it again later, run the same command.`);
if (opt.open) openBrowser(url);

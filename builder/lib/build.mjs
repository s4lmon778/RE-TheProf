// materials/ -> site/: the whole build, in order. Every step is deterministic: the same files give
// the same page.
import {cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {basename, extname, join, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SUPPORTED, extract, pretty} from './extract.mjs';
import {kindOf, isPracticeExam, versionOf} from './sort.mjs';
import {buildConcepts} from './concepts.mjs';
import {detectName} from './name.mjs';
import {embedChunks, renderThumbs} from './media.mjs';

const TEMPLATE = fileURLToPath(new URL('../template/', import.meta.url));
export const MARK = '.re-theprof'; // marks a site/ folder this tool made, so it is safe to replace
const WEB = 'course-data/';

const natural = (a, b) => a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'});
const urlOf = (rel) => rel.split('/').map(encodeURIComponent).join('/');

/** Every file under dir (posix paths relative to dir), skipping hidden files, Office lock files and tool folders. */
export function listFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, {withFileTypes: true})) {
      if (e.name.startsWith('.') || e.name.startsWith('~$') || e.name === 'node_modules' || e.name === '__MACOSX') continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort(natural);
}

// The page is made in a folder beside site/ and swapped in only when it is complete, so a run that
// fails (no text, a crash, Ctrl+C) leaves the last good page as it was.
export async function build(opts) {
  const tmp = `${opts.out}.building`;
  rmSync(tmp, {recursive: true, force: true});
  try {
    const r = await buildInto({...opts, out: tmp});
    rmSync(opts.out, {recursive: true, force: true});
    try {
      renameSync(tmp, opts.out);
    } catch {
      cpSync(tmp, opts.out, {recursive: true}); // a folder held open (e.g. on a synced drive) cannot be renamed
      rmSync(tmp, {recursive: true, force: true});
    }
    return r;
  } catch (err) {
    rmSync(tmp, {recursive: true, force: true});
    throw err;
  }
}

async function buildInto({materials, out, name, folder = '', prof, log = console.log}) {
  const all = listFiles(materials);
  const files = all.filter((f) => SUPPORTED.has(extname(f).toLowerCase()));
  const skipped = all.filter((f) => !SUPPORTED.has(extname(f).toLowerCase()));
  if (!files.length) throw new Error(`No course files found in ${materials}\nPut PDFs, HTML pages, Markdown, text or notebooks there (subfolders are fine) and run the command again.`);

  // a fresh page from the template (cli.mjs only lets us replace a site/ this tool made)
  cpSync(TEMPLATE, out, {recursive: true});
  const DATA = join(out, 'course-data');
  mkdirSync(join(DATA, 'materials'), {recursive: true});
  // marks the folder as ours (safe to replace) and remembers the options for the next run
  writeFileSync(join(out, MARK), JSON.stringify({note: 'Made by RE-TheProf; rebuilt when materials/ changes.'}) + '\n');

  // ---- read and sort every file
  log(`\nReading ${files.length} files${skipped.length ? ` (skipping ${skipped.length} of other types: ${[...new Set(skipped.map((f) => extname(f).toLowerCase() || basename(f)))].slice(0, 6).join(' ')})` : ''}`);
  const chunks = [];
  const cards = [];
  const solutions = [];
  const counts = {};
  for (const rel of files) {
    const src = join(materials, ...rel.split('/'));
    let passages;
    try {
      passages = await extract(src);
    } catch (err) {
      log(`  ! ${rel}: could not be read (${String(err.message || err).split('\n')[0]}), skipped`);
      continue;
    }
    const isPdf = extname(rel).toLowerCase() === '.pdf';
    const pages = isPdf ? Math.max(0, ...passages.map((p) => p.page || 0)) : 0;
    const kind = kindOf(rel, isPdf ? {pages, chars: passages.reduce((n, p) => n + p.text.length, 0)} : null);
    counts[kind] = (counts[kind] || 0) + 1;
    const dest = join(DATA, 'materials', ...rel.split('/'));
    mkdirSync(join(dest, '..'), {recursive: true});
    cpSync(src, dest);
    const url = `${WEB}materials/${urlOf(rel)}`;
    const doc = pretty(basename(rel, extname(rel)));
    for (const p of passages) chunks.push({id: chunks.length, kind, doc, topic: '', title: p.title, page: p.page, url: p.page ? `${url}#page=${p.page}` : url, text: p.text});
    if (isPdf && kind === 'exam' && isPracticeExam(rel)) cards.push({rel, src, url, doc, pages});
    if (isPdf && kind === 'solution' && /\b(practice|mock|sample|generated|exams?|finals?|midterms?)\b/i.test(rel.replace(/[^a-z0-9]+/gi, ' '))) solutions.push({rel, src, url, doc, pages});
    if (!passages.length) log(`  · ${rel}: no text found (scanned images?), kept as a file only`);
  }
  const order = ['lecture', 'assignment', 'course-page', 'reading', 'notes', 'exam', 'solution'];
  const NAMES = {lecture: 'lectures', assignment: 'assignments', 'course-page': 'course pages', reading: 'readings', notes: 'notes', exam: 'exams', solution: 'solutions'};
  log(`  sorted: ${order.filter((k) => counts[k]).map((k) => `${counts[k]} ${NAMES[k]}`).join(', ')}`);
  if (!chunks.length) throw new Error('None of the files had any text to search (scanned PDFs need OCR first).');
  log(`  ${chunks.length} passages to search`);
  // the course's name: as given, else as the files print it (code, and the term only if stated),
  // else the folder's name
  if (!name) {
    name = detectName(chunks, folder) || folder.replace(/[-_]+/g, ' ').trim() || 'My course';
    log(`  course: ${name} (from your files; change it with --name)`);
  }

  // ---- concepts for the word map
  // the word map shows the course, so practice exams (instructions, point boxes) stay out of it;
  // they are still searchable
  const course = chunks.filter((c) => c.kind !== 'exam' && c.kind !== 'solution');
  const concepts = buildConcepts(course.length >= 5 ? course : chunks);
  if (!concepts.terms.length) throw new Error('Not enough text to find any concepts: add more course files and run again.');
  log(`  ${concepts.terms.length} concepts in ${Object.keys(concepts.topics).length} topics, led by: ${concepts.terms.slice(0, 6).map((t) => t.t).join(', ')}`);

  // ---- practice exams as cards
  const thumbsDir = join(DATA, 'thumbs');
  const exams = [];
  cards.sort((a, b) => natural(a.rel, b.rel));
  for (const [i, c] of cards.entries()) {
    const v = versionOf(basename(c.rel, extname(c.rel))) || String.fromCharCode(65 + i);
    const t = await renderThumbs(c.src, thumbsDir, `exam-${i + 1}`).catch(() => []);
    exams.push({v, name: c.doc, title: '', href: c.url, blurb: '', meta: [`${c.pages} page${c.pages === 1 ? '' : 's'}`], thumbs: t.map((f) => `${WEB}thumbs/${f}`)});
  }
  let sol = null;
  if (solutions.length) {
    const s = solutions.sort((a, b) => natural(a.rel, b.rel))[0];
    const t = await renderThumbs(s.src, thumbsDir, 'solutions').catch(() => []);
    sol = {v: '✓', href: s.url, title: s.doc, blurb: solutions.length > 1 ? `Also in the search: ${solutions.slice(1).map((x) => x.doc).join(', ')}.` : '', thumbs: t.map((f) => `${WEB}thumbs/${f}`)};
  }
  if (exams.length || sol) log(`  exam cards: ${exams.length} practice exam${exams.length === 1 ? '' : 's'}${sol ? ' + worked solutions' : ''}`);

  // ---- semantic search
  log('\nIndexing for semantic search (the first run downloads a 23 MB model)');
  await embedChunks(chunks, DATA, (n, total) => process.stdout.isTTY && process.stdout.write(`\r  ${n}/${total} passages`), log);
  if (process.stdout.isTTY) process.stdout.write('\n');

  // ---- the page's words
  const tag = name;
  const title = ['RE‑The', prof];
  const n = exams.length;
  const count = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] ?? String(n);
  const site = {
    text: {
      pageTitle: `RE-The${prof} · ${tag}`,
      eyebrow: tag,
      title,
      lede: `${concepts.terms.length} concepts from ${tag}, scattered as a word map. Hover to read them, click one to search every page of the course.`,
      searchEyebrow: `Search engine · ${tag}`,
      searchTitle: `Ask anything about ${tag}.`,
      searchSub: `Search a word, a phrase or a whole concept across all of ${tag}${n || sol ? ', practice exams included' : ''}. Every result opens at the page it comes from.`,
      examsEyebrow: `Practice exams · ${tag}`,
      examsTitle: `${count} practice exam${n === 1 ? '' : 's'} for ${tag}.`,
      examsSub: `Open one here, or download the PDF.${sol ? ' The answers are in the last card.' : ''}`,
    },
    figures: [{label: 'Cloud', src: null, icon: 'cloud'}],
    exams,
    solutions: sol,
    stat3: n ? {label: 'practice exams', value: n} : null,
    examFilterLabel: 'Exams',
  };
  writeFileSync(join(DATA, 'chunks.json'), JSON.stringify(chunks));
  writeFileSync(join(DATA, 'concepts.json'), JSON.stringify(concepts));
  writeFileSync(join(DATA, 'site.json'), JSON.stringify(site, null, 1));
  const size = (d) => readdirSync(d, {withFileTypes: true}).reduce((s, e) => s + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
  return {name, files: files.length, chunks: chunks.length, concepts: concepts.terms.length, exams: n, solutions: !!sol, mb: size(out) / 1e6};
}

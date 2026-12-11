// Text out of every supported file, as passages: one per PDF page or slide, one per heading
// section of HTML, Markdown and notebooks, paragraphs of plain text. Long passages are cut at line
// breaks so a search hit always points at something readable.
import {readFileSync} from 'node:fs';
import {extname, basename} from 'node:path';

export const SUPPORTED = new Set(['.pdf', '.html', '.htm', '.md', '.markdown', '.txt', '.ipynb']);
const MAX_CHUNK = 1800;

export const clean = (t) =>
  t
    .replace(/ /g, ' ')
    .replace(/�/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

const stripEnds = (s, chars) => {
  let a = 0;
  let b = s.length;
  while (a < b && chars.includes(s[a])) a++;
  while (b > a && chars.includes(s[b - 1])) b--;
  return s.slice(a, b);
};

export const firstLine = (t) => {
  for (let line of t.split('\n')) {
    line = stripEnds(line, ' #*-•\t');
    if (line.length > 3 && !/^[\d\W]+$/.test(line)) return line.slice(0, 90);
  }
  return '';
};

/** "L4_Parallel-Basics" -> "L4 Parallel Basics"; the name a file goes by on the page */
export const pretty = (stem) =>
  stem
    .replace(/_+/g, ' ')
    .replace(/(?<=[a-z])-(?=[A-Z])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function* splitLong(title, text) {
  if (text.length <= MAX_CHUNK) {
    yield [title, text];
    return;
  }
  let buf = [];
  let n = 0;
  let part = 1;
  for (const line of text.split('\n')) {
    if (n + line.length > MAX_CHUNK && buf.length) {
      yield [part === 1 ? title : `${title} (${part})`, buf.join('\n')];
      part++;
      buf = [];
      n = 0;
    }
    buf.push(line);
    n += line.length + 1;
  }
  if (buf.length) yield [part === 1 ? title : `${title} (${part})`, buf.join('\n')];
}

const sectionsByHeading = (text, re) => {
  const out = [];
  let head = '';
  let body = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(re);
    if (m) {
      if (body.join('').trim()) out.push([head, body.join('\n')]);
      head = m[1].trim();
      body = [];
    } else body.push(line);
  }
  if (body.join('').trim()) out.push([head, body.join('\n')]);
  return out;
};

// ---------------------------------------------------------------- HTML -> text ("## " marks h1-h3)
const ENT = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', reg: '®', times: '×', middot: '·', bull: '•', rarr: '→', larr: '←', deg: '°', plusmn: '±', le: '≤', ge: '≥', ne: '≠', sup2: '²', frac12: '½'};
export const unescapeHtml = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });

export const htmlText = (src) => {
  src = src.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '');
  const parts = [];
  let skip = 0;
  const SKIP = new Set(['nav', 'svg']);
  const BREAK = new Set(['p', 'li', 'br', 'div', 'tr', 'h4', 'h5', 'h6', 'section', 'article', 'header', 'footer', 'table', 'ul', 'ol', 'dd', 'dt', 'pre', 'blockquote']);
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?>|<![^>]*>|<\?[^>]*>|([^<]+)|</g;
  let m;
  while ((m = re.exec(src))) {
    if (m[3] != null) {
      if (!skip) parts.push(m[3]);
      continue;
    }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    const close = m[1] === '/';
    if (SKIP.has(tag)) {
      if (close) skip && skip--;
      else if (!/\/>$/.test(m[0])) skip++;
    } else if (!skip) {
      if (/^h[1-3]$/.test(tag)) parts.push(close ? '\n' : '\n## ');
      else if (BREAK.has(tag)) parts.push('\n');
    }
  }
  return unescapeHtml(parts.join(''));
};

// ---------------------------------------------------------------- PDF
let pdfjs = null;
const loadPdf = async () => (pdfjs ??= await import('pdfjs-dist/legacy/build/pdf.mjs'));

export async function openPdf(path) {
  const {getDocument} = await loadPdf();
  const task = getDocument({data: new Uint8Array(readFileSync(path)), useSystemFonts: true, disableFontFace: true, isEvalSupported: false, verbosity: 0});
  const doc = await task.promise;
  doc.close = () => task.destroy(); // pdf.js 6: the loading task owns the worker and the memory
  return doc;
}

/** One page's text with line breaks where the lines are, and spaces where words were set apart. */
const pageText = async (page) => {
  const tc = await page.getTextContent();
  let out = '';
  let lastY = null;
  let lastEnd = null;
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    const y = it.transform[5];
    const x = it.transform[4];
    if (lastY !== null && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
    else if (lastEnd !== null && !out.endsWith('\n') && !/\s$/.test(out) && it.str && !/^\s/.test(it.str) && x - lastEnd > 1) out += ' ';
    out += it.str;
    if (it.hasEOL) out += '\n';
    lastY = y;
    lastEnd = x + (it.width || 0);
  }
  return out;
};

/** [{page|null, title, text}] for one file. */
export async function extract(path) {
  const ext = extname(path).toLowerCase();
  const out = [];
  if (ext === '.pdf') {
    const doc = await openPdf(path);
    try {
      for (let i = 1; i <= doc.numPages; i++) {
        const t = clean(await pageText(await doc.getPage(i)));
        if (t.length >= 40) for (const [title, part] of splitLong(firstLine(t) || `Page ${i}`, t)) out.push({page: i, title, text: part});
      }
    } finally {
      await doc.close();
    }
    return out;
  }
  const raw = readFileSync(path, 'utf8');
  let secs;
  if (ext === '.html' || ext === '.htm') secs = sectionsByHeading(htmlText(raw), /^## (.+)$/);
  else if (ext === '.ipynb') {
    let nb = {};
    try {
      nb = JSON.parse(raw);
    } catch {
      return out;
    }
    const cells = (nb.cells || []).filter((c) => c.cell_type === 'markdown' || c.cell_type === 'code').map((c) => [].concat(c.source || []).join(''));
    secs = sectionsByHeading(cells.join('\n'), /^#{1,3} (.+)$/);
  } else if (ext === '.md' || ext === '.markdown') secs = sectionsByHeading(raw, /^#{1,3} (.+)$/);
  else secs = [['', raw]];
  const stem = basename(path, extname(path));
  for (const [head, body0] of secs) {
    const body = clean(body0);
    if (body.length < 40) continue;
    for (const [title, part] of splitLong(head || firstLine(body) || pretty(stem), body)) out.push({page: null, title, text: part});
  }
  return out;
}

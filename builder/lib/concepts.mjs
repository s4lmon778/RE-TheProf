// The word map's concepts, picked from the course text itself: 1-3 word phrases scored by how
// often and how widely they recur, how often they head a slide, and whether they read like a name
// (acronyms, identifiers) rather than a plain word. Boilerplate (slide footers, headers) and code
// are left out of the counting. Each concept gets a topic (its lecture, or its kind of material) and
// up to six related concepts (those it shares passages with).

const STOP = new Set(`
a an the and or of to in on for with by from as at is are was were be been being this that these those it its it's
we you they he she i me my our your their them us not no yes do does did done can could should would will may might
must shall if then else when where which who whom what why how than there here also just only very more most much many
some any all each every both few other such same own so too into over under about after before above below between
through during out up down off again further once while because until against among per via vs etc e g i e ie eg
one two three four five six seven eight nine ten first second third new old use used using uses get gets got make makes
made let lets see seen look like need needs needed take takes way ways thing things lot lots example examples
today lecture lectures slide slides question questions answer answers course class week quiz pm am http https www com
org edu html pdf png jpg image figure source sources credit credits recap note notes key idea ideas basic basics simple
simply typically usually often always never actually really well good bad better best right left part parts set sets
case cases point points time times number numbers amount kind kinds type types word words call called calls approx
around within without across along given give gives go goes going want wants page pages section sections chapter
following follow follows shown show shows assume assumed suppose note true false yes okay ok hello thanks thank
`.split(/\s+/).filter(Boolean));

const TOKEN = /[A-Za-z][A-Za-z0-9+#'\-]*[A-Za-z0-9+#]|[A-Za-z]/g;
const isUpper = (s) => s === s.toUpperCase() && s !== s.toLowerCase();
const stripQ = (s) => s.replace(/^'+|'+$/g, '');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Counter: a Map that keeps first-seen order, so ties break the same way every run. */
const inc = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
const mostCommon = (m) => {
  let best = null;
  let bn = -1;
  for (const [k, v] of m) if (v > bn) (best = k), (bn = v);
  return best;
};

const WORD = new RegExp(`^(?:${TOKEN.source})$`);

/** Runs of words a phrase may span: a phrase never crosses a line break, punctuation, or a word
 *  that is not a word ("150A", "2", "-"), so "CSE 150A/250A: AI: Probabilistic Models" gives no
 *  "AI Probabilistic Models". */
function* runs(text) {
  for (const seg of text.split(/[^A-Za-z0-9+#'\- \t]+/)) {
    let run = [];
    for (const w of seg.split(/[ \t]+/)) {
      const t = w.replace(/^[-']+|[-']+$/g, '');
      if (t && WORD.test(t)) run.push(t);
      else if (run.length) yield run, (run = []);
    }
    if (run.length) yield run;
  }
}

function* grams(text) {
  for (const toks of runs(text)) {
    const low = toks.map((t) => stripQ(t.toLowerCase()));
    for (const n of [1, 2, 3]) {
      for (let i = 0; i + n <= toks.length; i++) {
        const w = low.slice(i, i + n);
        if (w.some((x) => STOP.has(x) || x.length < 2)) continue;
        if (n === 1 && w[0].length < 3 && !isUpper(toks[i])) continue;
        yield [w.join(' '), toks.slice(i, i + n).join(' ')];
      }
    }
  }
}

// a slide title in capitals ("HIDDEN MARKOV MODELS"), as opposed to an acronym ("EM", "HMM")
const shouted = (form) => form.split(' ').every(isUpper) && Math.max(...form.split(' ').map((w) => w.length)) >= 5;

const natural = (x) => x.split(/(\d+)/).map((t, i) => (i % 2 ? Number(t) : t.toLowerCase()));
const cmpNatural = (a, b) => {
  const A = natural(a);
  const B = natural(b);
  for (let i = 0; i < Math.min(A.length, B.length); i++) if (A[i] !== B[i]) return A[i] < B[i] ? -1 : 1;
  return A.length - B.length;
};

// at most 28 characters, cut between words
const cut = (t, max = 28) => (t.length <= max ? t : t.slice(0, max - 1).replace(/[\s,:;·\-–(]+\S*$/, '') + '…');
const GENERIC_TITLE = /^(agenda|outline|overview|review|recap|summary|announcements?|logistics|admin|questions?|today|plan|contents|reminders?|q ?& ?a|thank you|thanks|references|introduction)\b/i;

// a file name that says only which one it is ("Lecture_07", "week3", "L12")
const PLAIN = /^(lecture|lec|week|chapter|unit|module|session|class|l)[\s_\-.]*0*(\d+)$/i;

/** topic label for a lecture: from its file name, or, when the name is only "Lecture 07", from the
 *  deck's first slide title that is not on other decks too (not "Agenda", "Review", the course header) */
const topicLabel = (doc, deckTitle = null) => {
  const plain = doc.match(PLAIN);
  if (plain) {
    const n = /^(l|lec|lecture)$/i.test(plain[1]) ? `L${plain[2]}` : `${plain[1][0].toUpperCase()}${plain[1].slice(1).toLowerCase()} ${plain[2]}`;
    return deckTitle ? cut(`${n} · ${deckTitle}`) : n.replace(/^L(\d)/, 'Lecture $1');
  }
  let t = doc.replace(/^(?:[Ll](?:ecture)?|[Ww](?:eek)?|[Cc]h(?:apter)?|[Uu]nit)?\s*\d+[\s\-_.:]*/, '') || doc;
  t = t.replace(/(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, ' ').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  return (t.slice(0, 1).toUpperCase() + t.slice(1)).slice(0, 28);
};

const LABEL = {lecture: 'Lectures', assignment: 'Assignments', 'course-page': 'Course site', reading: 'Readings', notes: 'Notes', exam: 'Exams', solution: 'Exams', other: 'Other'};

// course admin and campus words: true on every syllabus, never the course's subject
const ADMIN = new Set(`university college school department engineering california san diego campus prof professor
instructor ta tas tutor office hours grace period late policy please pts points grade grading deadline due canvas piazza
gradescope zoom email syllabus agenda appendix overview summary motivation outline prerequisites`.split(/\s+/));
// variables and indices ("s0", "ot", "st-1", "r1"), not words
const NOTATION = /^[a-z]{1,2}(\d+|t|t[-+]\d)?$/;

export function buildConcepts(chunks, maxConcepts = 250) {
  const texts = chunks.map((c) => `${c.title}\n${c.text}`);
  const N = chunks.length;
  // topics: each lecture is a topic when there are a handful; otherwise one per kind of material
  const lectDocs = new Set(chunks.filter((c) => c.kind === 'lecture').map((c) => c.doc));
  const perDoc = lectDocs.size > 0 && lectDocs.size <= 20;
  const groupOf = (c) => (c.kind === 'lecture' && perDoc ? 'doc-' + c.doc.toLowerCase().replace(/\W+/g, '-').replace(/^-+|-+$/g, '') : c.kind === 'solution' ? 'exam' : c.kind);
  const groups = chunks.map(groupOf);
  // slide titles that several decks share are boilerplate; a deck's first other title names it
  const normT = (t) => t.trim().toLowerCase().replace(/\s+/g, ' ');
  const titleDocs = new Map();
  for (const c of chunks) {
    const k = normT(c.title);
    if (!titleDocs.has(k)) titleDocs.set(k, new Set());
    titleDocs.get(k).add(c.doc);
  }
  const deckTitle = new Map();
  for (const c of chunks) {
    if (c.kind !== 'lecture' || deckTitle.has(c.doc) || !PLAIN.test(c.doc)) continue;
    const t = c.title.trim().replace(/\s+/g, ' ');
    if (t.length >= 4 && t.length <= 60 && /[a-z]{3}/.test(t) && titleDocs.get(normT(t)).size < 3 && !/^(lecture|week|chapter)\b/i.test(t) && !GENERIC_TITLE.test(t)) deckTitle.set(c.doc, t);
  }
  const topicNames = new Map();
  chunks
    .map((c, i) => [c, groups[i]])
    .sort((a, b) => (a[1].startsWith('doc-') === b[1].startsWith('doc-') ? cmpNatural(a[0].doc, b[0].doc) : a[1].startsWith('doc-') ? -1 : 1))
    .forEach(([c, g]) => topicNames.has(g) || topicNames.set(g, g.startsWith("doc-") ? topicLabel(c.doc, deckTitle.get(c.doc)) : LABEL[g] || g[0].toUpperCase() + g.slice(1)));

  const norm = (line) => line.trim().toLowerCase().replace(/\d+/g, '#');
  const lineDf = new Map();
  for (const t of texts) for (const x of new Set(t.split('\n').filter((x) => x.trim()).map(norm))) inc(lineDf, x);
  const rep = Math.max(4, Math.floor(0.03 * N));
  const codeish = /[;{}=<>[\]]|\w\(|^\s*(def|class|import|return|for|if|print)\b|\w_\w/;
  const prose = (t) => t.split('\n').filter((x) => (lineDf.get(norm(x)) || 0) < rep && !codeish.test(x)).join('\n');
  const body = texts.map(prose);
  const titles = chunks.map((c) => ((lineDf.get(norm(c.title)) || 0) < rep ? c.title : ''));

  const tf = new Map();
  const df = new Map();
  const titleHits = new Map();
  const forms = new Map();
  const where = new Map();
  const docsOf = new Map();
  chunks.forEach((c, i) => {
    const seen = new Set();
    for (const [g, orig] of grams(body[i])) {
      inc(tf, g);
      if (!forms.has(g)) forms.set(g, new Map());
      inc(forms.get(g), orig);
      if (!seen.has(g)) {
        seen.add(g);
        inc(df, g);
        if (!where.has(g)) where.set(g, new Set()), docsOf.set(g, new Set());
        where.get(g).add(i);
        docsOf.get(g).add(c.doc);
      }
    }
    for (const [g] of grams(titles[i])) inc(titleHits, g);
  });
  const nDocs = new Set(chunks.map((c) => c.doc)).size;
  let cands = [];
  for (const [g, n] of tf) {
    if ((df.get(g) || 0) < 2 || n < 3 || /^\d+$/.test(g.replace(/ /g, ''))) continue;
    const k = g.split(' ').length;
    let score = Math.log1p(n) * Math.log1p(N / df.get(g)) * (1 + 0.6 * Math.min(titleHits.get(g) || 0, 4)) * [1.0, 1.5, 1.6][k - 1];
    score *= Math.log1p(docsOf.get(g).size); // a concept recurs across documents, not just one
    if (df.get(g) > 0.4 * N || docsOf.get(g).size > 0.6 * nDocs) score *= 0.3; // everywhere: course name, filler
    // plain single words are rarely the concept; acronyms, names and identifiers are
    const f = forms.get(g);
    let lowerN = 0;
    for (const [s, v] of f) if (s === s.toLowerCase()) lowerN += v;
    const lowShare = lowerN / n;
    // the usual spelling, ignoring slide titles in capitals when the text also spells it normally
    let usual = mostCommon(f);
    if (shouted(usual)) {
      const calm = new Map([...f].filter(([s]) => !shouted(s)));
      let calmN = 0;
      for (const v of calm.values()) calmN += v;
      if (calmN >= 0.15 * n) usual = mostCommon(calm);
    }
    const special = /[A-Z]{2}|\d|[a-z][A-Z]/.test(usual);
    if (k === 1 && lowShare > 0.2 && !special) score *= 0.22;
    // a word capitalised only at the start of a line ("Please") is not a name
    if (k === 1 && lowShare <= 0.2 && !special) {
      const re = new RegExp(`[a-z,;:] ${esc(usual)}\\b`, 'g');
      let mid = 0;
      for (const i of where.get(g)) mid += (body[i].match(re) || []).length;
      if (mid < 2) score *= 0.35;
    }
    if (/^(q|pa|hw|lab|l|p|ex|problem|question)\d+[a-z]?$/.test(g)) continue; // labels, not concepts
    const ws = g.split(' ');
    if (ws.every((w) => ADMIN.has(w)) || ws.filter((w) => NOTATION.test(w) && !/^[a-z]{2}$/.test(w)).length * 2 >= ws.length) continue;
    // course codes ("CSE150A", "UCSD CSE150A") and notation fragments ("S2", "T1", "OT+1") are not concepts
    if (g.split(' ').some((w) => /^[a-z]{2,5}\d{2,3}[a-z]{0,2}$/.test(w)) || (k === 1 && usual.length <= 4 && /[\d+]/.test(usual))) continue;
    // logistics (office hours, the TAs' names, Canvas) live on the course-site pages, not in the lectures
    const onSite = [...where.get(g)].filter((i) => chunks[i].kind === 'course-page').length;
    if (onSite >= 0.6 * where.get(g).size) score *= 0.25;
    // the university or course header printed on every slide
    if (docsOf.get(g).size > 0.75 * nDocs) continue;
    let form = usual;
    if (form !== form.toLowerCase() && !form.split(' ').some((w) => isUpper(w) && w.length > 1) && lowerN >= 0.3 * n) form = form.toLowerCase();
    cands.push({g, t: form, aka: [], hits: [...where.get(g)].sort((a, b) => a - b), score});
  }
  cands.sort((a, b) => b.score - a.score || (a.g < b.g ? -1 : a.g > b.g ? 1 : 0));
  const cap = Math.min(250, maxConcepts);
  const kept = [];
  const keys = new Set();
  const pairs = (w) => new Set(w.slice(1).map((x, i) => `${w[i]} ${x}`));
  for (const x of cands) {
    const g = x.g;
    // a word mostly seen inside a longer kept phrase adds nothing on its own
    if ([...keys].some((k) => k !== g && (k.split(' ').includes(g) || (g.includes(' ') && k.includes(g))))) {
      let inside = 0;
      for (const k of keys) if (k !== g && k.includes(g)) inside += tf.get(k);
      if (inside > 0.6 * tf.get(g)) continue;
    }
    if ((g.endsWith('s') && keys.has(g.slice(0, -1))) || keys.has(g + 's')) continue;
    const w = g.split(' ');
    if (w.length > 1) {
      const pw = pairs(w);
      if ([...keys].some((k) => k.includes(' ') && [...pairs(k.split(' '))].some((p) => pw.has(p)))) continue;
    }
    kept.push(x);
    keys.add(g);
    if (kept.length >= cap * 2) break;
  }
  cands = kept;
  for (const x of cands) {
    const by = new Map();
    for (const i of x.hits) inc(by, groups[i]);
    x.topic = mostCommon(by);
  }
  cands.sort((a, b) => b.score - a.score || (a.t.toLowerCase() < b.t.toLowerCase() ? -1 : a.t.toLowerCase() > b.t.toLowerCase() ? 1 : 0));
  // the word map's highlight table holds 256. Every topic first gets its own best few, so hovering
  // any topic lights a real patch of the map (a short lecture's concepts would otherwise lose out
  // to the long ones'); the rest go by score.
  const byTopic = new Map();
  for (const x of cands) byTopic.has(x.topic) ? byTopic.get(x.topic).push(x) : byTopic.set(x.topic, [x]);
  const share = Math.max(4, Math.min(14, Math.floor((cap * 0.8) / Math.max(1, byTopic.size))));
  const picked = new Set();
  for (const list of byTopic.values()) list.slice(0, share).forEach((x) => picked.add(x));
  for (const x of cands) if (picked.size < cap) picked.add(x);
  cands = cands.filter((x) => picked.has(x)).slice(0, cap);
  const top = cands.length ? Math.max(...cands.map((x) => x.score)) : 1;
  const sets = cands.map((x) => new Set(x.hits));
  const terms = cands.map((x, i) => {
    const rels = [];
    cands.forEach((o, j) => {
      if (i === j) return;
      let inter = 0;
      for (const h of sets[i]) if (sets[j].has(h)) inter++;
      if (inter >= 2) {
        const jac = inter / (sets[i].size + sets[j].size - inter);
        if (jac > 0.07) rels.push([jac, o.t]);
      }
    });
    rels.sort((a, b) => b[0] - a[0] || (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0));
    return {t: x.t, aka: x.aka, w: Math.round(Math.max(0.05, (x.score / top) ** 0.6) * 1000) / 1000, n: x.hits.length, topic: x.topic, rel: rels.slice(0, 6).map((r) => r[1])};
  });
  const used = new Set(terms.map((t) => t.topic));
  return {topics: Object.fromEntries([...topicNames].filter(([k]) => used.has(k))), terms};
}

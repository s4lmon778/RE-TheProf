import './showcase.css';
import {createWordMap} from './wordmap/wordmap.js';
import {createSearch, snippet} from './search/search.js';

const BASE = import.meta.env.BASE_URL;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (matchMedia('(hover: none)').matches) $('#hint').textContent = 'Tap a word to search it · tap the switch to morph';

const concepts = await fetch(`${BASE}data/concepts.json`).then((r) => r.json());
const termIndex = new Map(concepts.terms.map((t, i) => [t.t.toLowerCase(), i]));
$('#stat-terms').textContent = concepts.terms.length;
$('#stat-concepts').textContent = concepts.terms.length;

const topbar = $('.topbar');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > innerHeight * 0.6), {passive: true});

// ------------------------------------------------------------------ finals
const FINALS = [
  {v: 'A', file: 'DSC102_Practice_Final_A.pdf', title: 'Mechanisms and bottlenecks', blurb: 'Leans on why things are slow. Scenarios include scanning a 20M-row table and a MapReduce job over product prices.'},
  {v: 'B', file: 'DSC102_Practice_Final_B.pdf', title: 'Global state and exact accounting', blurb: 'Leans on counting things exactly. Scenarios include a 30M-row table and a MapReduce job over station temperatures.'},
  {v: 'C', file: 'DSC102_Practice_Final_C.pdf', title: 'Schedules and changed assumptions', blurb: 'Leans on schedules and what changes when one assumption does. Scenarios include a 50M-row table and course scores.'},
];
const SOL = {file: 'DSC102_Practice_Finals_Worked_Solutions.pdf', title: 'Worked solutions, all three finals'};
$('#cards').innerHTML =
  FINALS.map(
    (f) => `<article class="card">
      <p class="ver">${f.v}</p>
      <h3>Final ${f.v} · ${esc(f.title)}</h3>
      <p>${esc(f.blurb)}</p>
      <div class="meta"><span>9 problems</span><span>51 questions</span><span>92 pts</span></div>
      <div class="acts">
        <button class="btn primary" data-view="${f.file}" data-title="Final ${f.v} · ${esc(f.title)}">View</button>
        <a class="btn" href="${BASE}exams/${f.file}" download>Download PDF</a>
      </div>
    </article>`,
  ).join('') +
  `<article class="card sol">
    <p class="ver">A·B·C</p>
    <div><h3>${SOL.title}</h3><p>All 153 answers with the reasoning, the takeaway and the trap, each linked to the lecture page it comes from.</p></div>
    <div class="acts">
      <button class="btn primary" data-view="${SOL.file}" data-title="${SOL.title}">View</button>
      <a class="btn" href="${BASE}exams/${SOL.file}" download>Download PDF</a>
    </div>
  </article>`;

const viewer = $('#viewer');
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]');
  if (!b) return;
  const url = `${BASE}exams/${b.dataset.view}`;
  // mobile browsers don't render PDFs inside an iframe: hand them to the browser's own viewer
  if (matchMedia('(pointer: coarse), (max-width: 700px)').matches) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  $('#viewer-title').textContent = b.dataset.title;
  $('#viewer-dl').href = url;
  $('#viewer-tab').href = url;
  $('#viewer-frame').src = url;
  viewer.showModal();
});
$('#viewer-close').addEventListener('click', () => viewer.close());
// a click on the dimmed backdrop (the dialog element itself, outside its content) closes it
viewer.addEventListener('click', (e) => e.target === viewer && viewer.close());
viewer.addEventListener('close', () => ($('#viewer-frame').src = 'about:blank'));

// ------------------------------------------------------------------ topics
const topicsEl = $('#topics');
const topicKeys = Object.keys(concepts.topics);
topicsEl.innerHTML = topicKeys
  .filter((k) => concepts.terms.some((t) => t.topic === k))
  .map((k) => `<button type="button" data-topic="${k}">${esc(concepts.topics[k])}</button>`)
  .join('');

// ------------------------------------------------------------------ highlight priority: hover > topic > search
const hi = {hover: null, topic: null, search: null};
let wm = null;
const applyHi = () => wm?.setHighlights(hi.hover ?? hi.topic ?? hi.search ?? []);
const termsOfTopic = (k) => concepts.terms.flatMap((t, i) => (t.topic === k ? [i] : []));
const setTopic = (k) => {
  hi.topic = k ? termsOfTopic(k) : null;
  topicsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.topic === k));
  applyHi();
};
let pinnedTopic = null;
topicsEl.addEventListener('mouseover', (e) => {
  const b = e.target.closest('button');
  if (b) setTopic(b.dataset.topic);
});
topicsEl.addEventListener('mouseleave', () => setTopic(pinnedTopic));
topicsEl.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pinnedTopic = pinnedTopic === b.dataset.topic ? null : b.dataset.topic;
  setTopic(pinnedTopic);
});

// ------------------------------------------------------------------ tooltip
const tip = $('#tip');
const showTip = (i, x, y) => {
  if (i == null) {
    tip.hidden = true;
    return;
  }
  const t = concepts.terms[i];
  tip.innerHTML = `<span class="t-topic">${esc(concepts.topics[t.topic] || t.topic)}</span>
    <b>${esc(t.t)}</b>
    <p class="t-n">on ${t.n} slides &amp; questions</p>
    ${t.rel.length ? `<p class="t-rel">with ${t.rel.slice(0, 4).map(esc).join(' · ')}</p>` : ''}
    <p class="t-go">click to search ↓</p>`;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  const left = Math.min(x, innerWidth - r.width - 30);
  const top = Math.min(y, innerHeight - r.height - 30);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
};
const hoverTerm = (i) => {
  hi.hover = i == null ? null : [i, ...concepts.terms[i].rel.map((r) => termIndex.get(r.toLowerCase())).filter((x) => x != null)];
  applyHi();
};

// ------------------------------------------------------------------ word map
const canvas = $('#wordmap');
const morph = $('#morph');
const labels = morph.querySelectorAll('.morph-label');
/** The thumb rides the actual morph progress, so it travels with the words. */
const paintSwitch = (v, target = v) => {
  morph.style.setProperty('--p', v.toFixed(4));
  const on = target >= 0.5;
  morph.setAttribute('aria-checked', String(on));
  morph.setAttribute('aria-label', on ? 'Morph the word map back into the professor' : 'Morph the word map into Doraemon');
  labels[0].classList.toggle('on', !on);
  labels[1].classList.toggle('on', on);
};
paintSwitch(0);
const flip = () => {
  const to = wm.target >= 0.5 ? 0 : 1;
  wm.glideTo(to);
  morph.classList.remove('pulse');
  void morph.offsetWidth;
  morph.classList.add('pulse');
  paintSwitch(wm.mix, to);
};

try {
  wm = await createWordMap({
    canvas,
    concepts,
    figureA: `${BASE}data/figure-prof.png`,
    figureB: `${BASE}data/figure-doraemon.png`,
  });
  $('#loading').classList.add('done');
} catch (err) {
  console.error(err);
  $('#loading').textContent = 'The word map needs WebGL. Search and finals below still work.';
}

if (wm) {
  morph.addEventListener('click', () => {
    takeOver();
    flip();
  });

  let hovered = null;
  canvas.addEventListener('pointermove', (e) => {
    takeOver();
    hovered = wm.pointerAt(e.clientX, e.clientY);
    hoverTerm(hovered);
    showTip(hovered, e.clientX, e.clientY);
    canvas.style.cursor = hovered != null ? 'pointer' : 'crosshair';
  });
  canvas.addEventListener('pointerleave', () => {
    wm.pointerLeave();
    hovered = null;
    hoverTerm(null);
    showTip(null);
  });
  canvas.addEventListener('click', (e) => {
    takeOver();
    const i = wm.pointerAt(e.clientX, e.clientY);
    if (i == null) return;
    runQuery(concepts.terms[i].t, true);
    $('#search').scrollIntoView({behavior: reduced ? 'auto' : 'smooth'});
  });

  // render only while the hero is on screen
  new IntersectionObserver(([en]) => wm.setRunning(en.isIntersecting), {threshold: 0.02}).observe(canvas);
}

// ------------------------------------------------------------------ auto tour (teardown live-page rule)
// Left alone, the page tours itself with a cursor; any click, drag, key or pointer move on the map
// hands control to the visitor, and 25 s of quiet hands it back.
const IDLE = 25;
const LOOP = 27;
const TOUR = [
  {t: 0.0, term: 'cache'},
  {t: 4.6, term: 'Spark'},
  {t: 9.2, toggle: 1},
  {t: 14.2, term: 'agent'},
  {t: 18.4, topic: 'dataflow'},
  {t: 22.0, toggle: 0},
];
const chip = $('#tourchip');
const cur = $('#tourcursor');
const tour = {on: false, t0: 0, lastInput: performance.now() / 1000 - IDLE + 3, x: innerWidth * 0.62, y: innerHeight * 0.5, step: -1};
const paintChip = () => {
  chip.classList.toggle('on', tour.on);
  chip.innerHTML = tour.on ? '<i></i>AUTO TOUR · CLICK TO TAKE OVER' : '▶ RESUME TOUR';
};
function takeOver() {
  tour.lastInput = performance.now() / 1000;
  if (!tour.on) return;
  tour.on = false;
  cur.classList.remove('on', 'press');
  setTopic(pinnedTopic);
  hoverTerm(null);
  showTip(null);
  paintChip();
}
const startTour = () => {
  if (!wm || reduced) return;
  tour.on = true;
  tour.t0 = performance.now() / 1000;
  tour.step = -1;
  cur.classList.add('on');
  paintChip();
};
chip.addEventListener('click', (e) => {
  e.stopPropagation();
  if (tour.on) takeOver();
  else startTour();
});
for (const ev of ['keydown', 'wheel', 'pointerdown']) addEventListener(ev, (e) => !e.target.closest?.('#tourchip') && takeOver(), {passive: true});
paintChip();

const switchAt = (v) => {
  const r = morph.getBoundingClientRect();
  return {x: r.left + r.width * (v ? 0.75 : 0.25), y: r.top + r.height / 2};
};
const tourFrame = () => {
  requestAnimationFrame(tourFrame);
  const now = performance.now() / 1000;
  if (wm?.animating) paintSwitch(wm.mix, wm.target);
  if (!tour.on) {
    if (wm && !reduced && now - tour.lastInput > IDLE && document.visibilityState === 'visible' && scrollY < innerHeight * 0.4) startTour();
    return;
  }
  const c = (now - tour.t0) % LOOP;
  let k = 0;
  for (let i = 0; i < TOUR.length; i++) if (c >= TOUR[i].t) k = i;
  const s = TOUR[k];
  const sinceStep = c - s.t;
  if (k !== tour.step) {
    tour.step = k;
    tour.fired = false;
    hoverTerm(null);
    showTip(null);
    setTopic(null);
  }
  let tx = tour.x;
  let ty = tour.y;
  let press = false;
  if (s.term) {
    const i = termIndex.get(s.term.toLowerCase());
    const loc = i != null && wm.locate(i);
    if (loc) {
      const p = wm.toScreen(loc.x, loc.y);
      tx = p.x;
      ty = p.y;
      if (sinceStep > 1.4) {
        const got = wm.pointerAt(tour.x, tour.y);
        hoverTerm(got);
        showTip(got, tour.x, tour.y);
      }
    }
  } else if (s.toggle != null) {
    // glide to the side of the switch the morph is heading to, then press it
    const th = switchAt(s.toggle);
    tx = th.x;
    ty = th.y;
    press = sinceStep > 1.2 && sinceStep < 1.45;
    if (sinceStep > 1.3 && !tour.fired) {
      tour.fired = true;
      if ((wm.target >= 0.5 ? 1 : 0) !== s.toggle) flip();
    }
  } else if (s.topic) {
    const b = topicsEl.querySelector(`[data-topic="${s.topic}"]`);
    if (b) {
      const r = b.getBoundingClientRect();
      tx = r.left + r.width / 2;
      ty = r.top + r.height / 2;
      if (sinceStep > 1.3) setTopic(s.topic);
      press = sinceStep > 1.2 && sinceStep < 1.45;
    }
  }
  const kk = 1 - Math.exp(-1 / 60 / 0.28);
  tour.x += (tx - tour.x) * kk;
  tour.y += (ty - tour.y) * kk;
  if (s.term) wm.pointerAt(tour.x, tour.y);
  else wm.pointerLeave();
  cur.style.transform = `translate(${tour.x}px, ${tour.y}px)${press ? ' scale(.75)' : ''}`;
};
requestAnimationFrame(tourFrame);

// ------------------------------------------------------------------ search
const qEl = $('#q');
const resultsEl = $('#results');
const statusEl = $('#status');
const filtersEl = $('#filters');
const suggestEl = $('#suggest');
const SUGGEST = ['KV cache', 'why is copyji slower', 'shuffle', "Amdahl's law", 'lazy evaluation', 'context switch', 'BF16', 'prompt caching', 'egress'];
suggestEl.innerHTML = SUGGEST.map((s) => `<button type="button">${esc(s)}</button>`).join('');
suggestEl.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) runQuery(b.textContent, true);
});

statusEl.textContent = 'Loading the course index…';
const search = await createSearch({concepts});
$('#stat-chunks').textContent = search.chunks.length.toLocaleString();
statusEl.textContent = '';

let mode = 'keyword';
let kind = 'all';
let last = {q: '', res: []};
let shown = 12;
const KIND_LABEL = {lecture: 'Lecture', assignment: 'Assignment', 'course-page': 'Course site', exam: 'Practice final', solution: 'Worked solution'};
const kindOf = (c) => (c.kind === 'solution' ? 'exam' : c.kind);

const render = () => {
  const {q, res} = last;
  const filtered = res.filter((r) => kind === 'all' || kindOf(search.chunks[r.id]) === kind);
  const counts = {all: res.length};
  for (const r of res) counts[kindOf(search.chunks[r.id])] = (counts[kindOf(search.chunks[r.id])] || 0) + 1;
  filtersEl.querySelectorAll('button').forEach((b) => {
    const n = counts[b.dataset.kind] || 0;
    b.innerHTML = `${b.dataset.label}${q ? `<span>${n}</span>` : ''}`;
  });
  if (!q) {
    resultsEl.innerHTML = '';
    statusEl.textContent = '';
    return;
  }
  statusEl.textContent = filtered.length
    ? `${filtered.length} passages · ${mode === 'semantic' ? 'ranked by meaning' : 'ranked by keyword match'}`
    : `Nothing for “${q}”. ${mode === 'keyword' ? 'Try Semantic mode, which matches by meaning.' : 'Try a shorter phrase.'}`;
  resultsEl.innerHTML = filtered
    .slice(0, shown)
    .map(({id}) => {
      const c = search.chunks[id];
      const href = /^https?:/.test(c.url) ? c.url : `${BASE}${c.url}`;
      const where = c.page ? `Open p. ${c.page} ↗` : 'Open page ↗';
      return `<li><a class="result" href="${esc(href)}" target="_blank" rel="noopener">
        <span class="r-doc"><span class="tag">${KIND_LABEL[c.kind]}</span>${esc(c.doc)}</span>
        <span class="r-title">${esc(c.title)}</span>
        <span class="r-open">${where}</span>
        <span class="r-snip">${snippet(c.text, q)}</span>
      </a></li>`;
    })
    .join('');
  if (filtered.length > shown) resultsEl.insertAdjacentHTML('beforeend', `<li><button class="more" type="button" id="more">Show ${Math.min(12, filtered.length - shown)} more</button></li>`);
};
filtersEl.querySelectorAll('button').forEach((b) => (b.dataset.label = b.textContent));
filtersEl.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  kind = b.dataset.kind;
  filtersEl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  shown = 12;
  render();
});
resultsEl.addEventListener('click', (e) => {
  if (e.target.id === 'more') {
    shown += 12;
    render();
  }
});

let seq = 0;
const syncHash = (q) => {
  const h = q ? `#q=${encodeURIComponent(q)}${mode === 'semantic' ? '&m=semantic' : ''}` : '';
  if (location.hash !== h) history.replaceState(null, '', h || location.pathname + location.search);
};
async function runQuery(q, setInput = false) {
  if (setInput) qEl.value = q;
  q = q.trim();
  syncHash(q);
  const my = ++seq;
  shown = 12;
  if (!q) {
    last = {q: '', res: []};
    hi.search = null;
    applyHi();
    suggestEl.hidden = false;
    render();
    return;
  }
  suggestEl.hidden = true;
  let res;
  if (mode === 'semantic') {
    if (!search.semanticReady) {
      statusEl.textContent = 'Loading the semantic model (about 23 MB, once)…';
      try {
        await search.loadSemantic((p) => my === seq && (statusEl.textContent = `Loading the semantic model… ${Math.round(p * 100)}%`));
      } catch (err) {
        console.error(err);
        statusEl.textContent = 'The semantic model could not load. Keyword search still works.';
        return;
      }
    }
    res = await search.semantic(q);
  } else {
    res = search.keyword(q);
  }
  if (my !== seq) return;
  last = {q, res};
  hi.search = search.conceptsFor(q, res);
  applyHi();
  render();
}
let deb;
qEl.addEventListener('input', () => {
  clearTimeout(deb);
  deb = setTimeout(() => runQuery(qEl.value), mode === 'semantic' ? 350 : 140);
});
$('#searchform').addEventListener('submit', (e) => {
  e.preventDefault();
  runQuery(qEl.value);
});
document.querySelectorAll('.mode button').forEach((b) =>
  b.addEventListener('click', () => {
    setMode(b.dataset.mode);
    runQuery(qEl.value);
  }),
);
const setMode = (m) => {
  mode = m;
  document.querySelectorAll('.mode button').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.mode === m)));
};
// "/" jumps to search from anywhere; Esc in the box clears it
addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
  e.preventDefault();
  $('#search').scrollIntoView({behavior: reduced ? 'auto' : 'smooth'});
  qEl.focus({preventScroll: true});
});
qEl.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && qEl.value) {
    e.preventDefault();
    runQuery('', true);
  }
});
// a search lives in the URL hash (#q=...&m=semantic), so it can be shared or bookmarked
{
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('q')) {
    if (h.get('m') === 'semantic') setMode('semantic');
    runQuery(h.get('q'), true);
    requestAnimationFrame(() => $('#search').scrollIntoView());
  }
}
render();

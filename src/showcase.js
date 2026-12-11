import './showcase.css';
import {createWordMap} from './wordmap/wordmap.js';
import {createSearch, snippet} from './search/search.js';

const BASE = import.meta.env.BASE_URL;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// One engine, many courses: the page names its data folder (<body data-site="...">) and
// everything course-specific (words, figures, exams, copy) comes from the files in it.
const DATA = `${BASE}${document.body.dataset.site || 'data/'}`;
const getJSON = (f) => fetch(`${DATA}${f}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${f}: ${r.status}`))));
let concepts, site;
try {
  [concepts, site] = await Promise.all([getJSON('concepts.json'), getJSON('site.json')]);
} catch (err) {
  console.error(err);
  document.body.classList.add('empty');
  const box = $('#loading');
  if (document.body.dataset.empty === 'course') {
    // a self-built course page with nothing built yet: say how to build it, in place of the word map
    box.classList.add('empty-card');
    box.innerHTML = `<p class="eyebrow">Nothing built yet</p>
      <h2>Build your course to fill this page.</h2>
      <p>The word map, search and exams all come from <code>my-course/</code>. In your clone of the repo:</p>
      <pre><code>cp -r examples/sample-course my-course
npm run course
npm run course:preview</code></pre>
      <p class="fine">Then open <code>http://localhost:4173/</code>. Your page is built into <code>my-site/</code>.</p>
      <a class="btn primary" href="https://s4lmon778.github.io/RE-TheProf/#run">How to build yours →</a>`;
  } else {
    box.textContent = 'The course data could not load.';
  }
  throw err;
}
const asset = (rel) => (/^https?:/.test(rel) ? rel : `${BASE}${rel}`);
const figures = site.figures?.length ? site.figures : [{label: 'Word cloud', src: null, icon: 'cloud'}];
const twoShapes = figures.length > 1;

// copy from site.json (plain text only; the page's own copy stays when a field is absent)
const setText = (sel, v) => v != null && $(sel) && ($(sel).textContent = v);
const t = site.text || {};
setText('.hero .eyebrow', t.eyebrow);
if (t.title) $('.hero h1').innerHTML = [].concat(t.title).map(esc).join('<br />');
setText('#lede-text', t.lede);
setText('#search .eyebrow', t.searchEyebrow);
setText('#search h2', t.searchTitle);
setText('#search .sub', t.searchSub);
if (t.searchPlaceholder) $('#q').placeholder = t.searchPlaceholder;
setText('#finals .eyebrow', t.examsEyebrow);
setText('#finals h2', t.examsTitle);
setText('#finals-sub', t.examsSub);
setText('#finals-areas', t.examsAreas);
setText('#foot-text', t.footer);
if (t.pageTitle) document.title = t.pageTitle;
// a self-built page carries its own name in the top bar
if (document.body.dataset.empty === 'course' && t.title) setText('#brand span', [].concat(t.title).join('').replace(/\u2011/g, '-'));
if (site.stat3 === null) $('#stat3').remove();
else if (site.stat3) {
  setText('#stat3 dt', site.stat3.label);
  setText('#stat3 dd', site.stat3.value);
}
if (matchMedia('(hover: none)').matches) $('#hint').textContent = `Tap a word to search it${twoShapes ? ' · tap the switch to morph' : ''}`;
else if (!twoShapes) $('#hint').textContent = 'Hover to magnify · click a word to search it · press / to search';

const termIndex = new Map(concepts.terms.map((t, i) => [t.t.toLowerCase(), i]));
$('#stat-terms') && ($('#stat-terms').textContent = concepts.terms.length);
$('#stat-concepts').textContent = concepts.terms.length;

const topbar = $('.topbar');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > innerHeight * 0.6), {passive: true});

// ------------------------------------------------------------------ exams
const EXAMS = site.exams || [];
const SOL = site.solutions || null;
if (!EXAMS.length && !SOL) {
  $('#finals').remove();
  document.querySelector('.topbar a[href="#finals"]')?.remove();
} else {
  // a stack of real pages from the PDF (pre-rendered thumbnails); it fans out on hover and opens
  // the viewer on click. Without thumbnails the card shows its big outlined letter instead.
  const peek = (f, title, ver) =>
    f.thumbs?.length
      ? `<button class="peek" type="button" data-view="${esc(f.href)}" data-title="${esc(title)}" aria-label="Preview ${esc(title)}">
        ${[...f.thumbs].reverse().map((t, i, a) => `<img src="${esc(asset(t))}" alt="" loading="lazy" decoding="async" class="pg pg${a.length - 1 - i}" />`).join('')}
        <span class="ver-badge">${esc(ver)}</span><span class="peek-hint">Preview ↗</span>
      </button>`
      : `<p class="ver">${esc(ver)}</p>`;
  $('#cards').innerHTML =
    EXAMS.map(
      (f) => `<article class="card${f.thumbs?.length ? ' has-peek' : ''}">
      ${peek(f, `${f.name || `Final ${f.v}`} · ${f.title}`, f.v || '')}
      <h3>${esc(f.name || `Final ${f.v}`)} · ${esc(f.title)}</h3>
      <p>${esc(f.blurb || '')}</p>
      ${f.meta?.length ? `<div class="meta">${f.meta.map((m) => `<span>${esc(m)}</span>`).join('')}</div>` : ''}
      <div class="acts">
        <button class="btn primary" data-view="${esc(f.href)}" data-title="${esc(f.name || `Final ${f.v}`)} · ${esc(f.title)}">View</button>
        <a class="btn" href="${esc(asset(f.href))}" download>Download PDF</a>
      </div>
    </article>`,
    ).join('') +
    (SOL
      ? `<article class="card sol${SOL.thumbs?.length ? ' has-peek' : ''}">
    ${peek(SOL, SOL.title, SOL.v || '✓')}
    <div><h3>${esc(SOL.title)}</h3><p>${esc(SOL.blurb || '')}</p></div>
    <div class="acts">
      <button class="btn primary" data-view="${esc(SOL.href)}" data-title="${esc(SOL.title)}">View</button>
      <a class="btn" href="${esc(asset(SOL.href))}" download>Download PDF</a>
    </div>
  </article>`
      : '');
}

const viewer = $('#viewer');
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]');
  if (!b) return;
  const url = asset(b.dataset.view);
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
// a rail of ticks down the right edge (like a chat outline): each tick's length is the topic's
// share of concepts. Hovering it slides the names out, straight onto the word map with no panel;
// each row (name and tick) is one hover target, and rows near the pointer magnify like the macOS
// Dock. A topic lights the map only while it is hovered (or focused, or shown by the tour): nothing
// is pinned, so nothing can stay lit after the pointer has gone.
{
  const sizes = Object.fromEntries(topicKeys.map((k) => [k, concepts.terms.filter((t) => t.topic === k).length]));
  const most = Math.max(1, ...Object.values(sizes));
  topicsEl.innerHTML = topicKeys
    .filter((k) => sizes[k])
    .map(
      (k, i) =>
        `<button type="button" data-topic="${k}" aria-label="${esc(concepts.topics[k])}, ${sizes[k]} concepts" style="--w:${Math.round(10 + 22 * Math.sqrt(sizes[k] / most))}px;--i:${i}"><span class="lbl"><span class="in"><span class="nm">${esc(concepts.topics[k])}</span><b class="cnt">${sizes[k]}</b></span></span><i class="tick"></i></button>`,
    )
    .join('');
  topicsEl.insertAdjacentHTML('afterbegin', '<p class="cap" aria-hidden="true">Topics</p>');
  // every name's hit area is as wide as the longest one, so the rows make one solid target
  requestAnimationFrame(() => {
    const lw = Math.max(0, ...[...topicsEl.querySelectorAll('.lbl')].map((l) => l.offsetWidth));
    topicsEl.style.setProperty('--lw', `${Math.ceil(lw)}px`);
  });
}

// ------------------------------------------------------------------ highlight priority: hovered word > topic
// The map lights up only for what is under the pointer right now (or what the tour points at).
const hi = {hover: null, topic: null};
let wm = null;
const applyHi = () => wm?.setHighlights(hi.hover ?? hi.topic ?? []);
const termsOfTopic = (k) => concepts.terms.flatMap((t, i) => (t.topic === k ? [i] : []));
const setTopic = (k) => {
  hi.topic = k ? termsOfTopic(k) : null;
  topicsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.topic === k));
  applyHi();
};
// the rail's open state is driven in one place, by the pointer, the keyboard and the tour alike
const rail = (() => {
  const btns = [...topicsEl.querySelectorAll('button')];
  let hot = null;
  const open = (v) => topicsEl.classList.toggle('open', v);
  const light = (b) => {
    if (hot === b) return;
    hot?.classList.remove('hot');
    hot = b;
    b?.classList.add('hot');
  };
  // Dock magnification: each row swells by a bell curve of its distance to the pointer, about two
  // rows wide. Only transforms change, never layout, so the rows stay put under the pointer.
  const centre = (b) => b.offsetTop + b.offsetHeight / 2;
  const near = (y) => {
    for (const b of btns) {
      const d = (y - centre(b)) / 30;
      b.style.setProperty('--g', Math.exp(-d * d).toFixed(3));
    }
  };
  // the row under the pointer, by position rather than by hit-testing, since magnified rows overlap
  const at = (y) => btns.reduce((best, b) => (Math.abs(centre(b) - y) < Math.abs(centre(best) - y) ? b : best), btns[0]);
  const relax = () => btns.forEach((b) => b.style.removeProperty('--g'));
  const close = () => {
    open(false);
    relax();
    light(null);
  };
  return {btns, open, light, near, at, relax, close};
})();
let kb = false; // the rail is open from the keyboard (focus), not the pointer
let tapTimer = 0;
/** Close the rail and drop its topic: the one way out, whatever opened it. */
const release = () => {
  clearTimeout(tapTimer);
  kb = false;
  rail.close();
  setTopic(null);
};
const mouseLike = (e) => e.pointerType !== 'touch';
topicsEl.addEventListener('pointerenter', (e) => {
  if (!mouseLike(e)) return;
  takeOver(); // the visitor has the rail now: the tour must not close it under the pointer
  rail.open(true);
});
topicsEl.addEventListener('pointermove', (e) => {
  if (!mouseLike(e)) return;
  takeOver(); // counts as input, so the tour does not come back while the pointer is here
  rail.open(true);
  const y = e.clientY - topicsEl.getBoundingClientRect().top;
  rail.near(y);
  const b = e.target.closest('button') && rail.at(y);
  if (b && !b.classList.contains('hot')) {
    rail.light(b);
    setTopic(b.dataset.topic);
  } else if (!b && topicsEl.querySelector('.hot')) {
    // between the heading and the first row: nothing is hovered
    rail.light(null);
    setTopic(null);
  }
});
topicsEl.addEventListener('pointerleave', (e) => mouseLike(e) && !kb && release());
// a mouse press must not focus a row (focus would hold the rail open after the pointer leaves)
topicsEl.addEventListener('mousedown', (e) => e.preventDefault());
// touch has no hover: a tap shows the topic briefly, then it clears by itself
topicsEl.addEventListener('pointerup', (e) => {
  if (mouseLike(e)) return;
  const b = e.target.closest('button');
  if (!b) return;
  clearTimeout(tapTimer);
  if (b.classList.contains('on')) return setTopic(null);
  setTopic(b.dataset.topic);
  tapTimer = setTimeout(() => setTopic(null), 3000);
});
// keyboard: tab in, arrow keys move through the outline, Escape or tabbing out closes it
topicsEl.addEventListener('focusin', (e) => {
  const b = e.target.closest('button');
  if (!b || !b.matches(':focus-visible')) return;
  takeOver();
  kb = true;
  rail.open(true);
  rail.light(b);
  rail.near(b.offsetTop + b.offsetHeight / 2);
  setTopic(b.dataset.topic);
});
topicsEl.addEventListener('focusout', (e) => {
  if (topicsEl.contains(e.relatedTarget)) return;
  release();
});
topicsEl.addEventListener('keydown', (e) => {
  const i = rail.btns.indexOf(document.activeElement);
  if (i < 0) return;
  const j = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: rail.btns.length - 1}[e.key];
  if (j != null) {
    e.preventDefault();
    rail.btns[(j + rail.btns.length) % rail.btns.length].focus();
  } else if (e.key === 'Escape') {
    document.activeElement.blur();
    release();
  }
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
figures.slice(0, 2).forEach((f, i) => {
  labels[i].lastChild.textContent = f.label;
  labels[i].querySelector('.morph-ico').className = `morph-ico ico-${f.icon || (f.src ? 'prof' : 'cloud')}`;
});
if (!twoShapes) morph.hidden = true;
/** The thumb rides the actual morph progress, so it travels with the words. */
const paintSwitch = (v, target = v) => {
  morph.style.setProperty('--p', v.toFixed(4));
  const on = target >= 0.5;
  morph.setAttribute('aria-checked', String(on));
  morph.setAttribute('aria-label', `Morph the word map into ${figures[on ? 0 : 1]?.label || 'the other shape'}`);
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
    figureA: figures[0].src ? asset(figures[0].src) : null,
    figureB: twoShapes ? (figures[1].src ? asset(figures[1].src) : null) : undefined,
    scaleA: figures[0].scale || 1,
    scaleB: (twoShapes ? figures[1] : figures[0]).scale || 1,
    liftA: figures[0].lift ?? 1,
    liftB: (twoShapes ? figures[1] : figures[0]).lift ?? 1,
    layoutA: figures[0].layout || {},
    layoutB: (twoShapes ? figures[1] : figures[0]).layout || {},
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
// Left alone, the page tours itself with a cursor; any click, drag, key, wheel or mouse move
// hands control to the visitor, and 25 s of quiet hands it back.
const IDLE = 25;
const LOOP = 27;
// the tour visits the course's heaviest words, one topic, and the switch when there is one
const TOUR = (() => {
  if (site.tour) return site.tour;
  const top = concepts.terms.map((x, i) => [x, i]).sort((a, b) => b[0].w - a[0].w).slice(0, 3).map(([x]) => x.t);
  const topic = Object.keys(concepts.topics).find((k) => concepts.terms.some((x) => x.topic === k));
  return [
    {t: 0.0, term: top[0]},
    {t: 4.6, term: top[1]},
    ...(twoShapes ? [{t: 9.2, toggle: 1}] : []),
    {t: twoShapes ? 14.2 : 9.2, term: top[2]},
    ...(topic ? [{t: 18.4, topic}] : []),
    ...(twoShapes ? [{t: 22.0, toggle: 0}] : []),
  ].filter((x) => x.term !== undefined || !('term' in x));
})()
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
  rail.close();
  setTopic(null);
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

// safety nets: a missed pointerleave (a fast flick off the window, a scroll under a still pointer,
// a tab switch) must never leave the rail open or a highlight on the map
const dropHover = () => {
  if (!hi.hover) return;
  hoverTerm(null);
  showTip(null);
  wm?.pointerLeave();
};
const clearAll = () => {
  if (tour.on) return;
  if (!kb) release();
  dropHover();
};
addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType === 'touch') return;
    // any real mouse movement, anywhere on the page, hands the tour over (not only on the map)
    if (tour.on) return takeOver();
    if (!kb && topicsEl.classList.contains('open') && !topicsEl.contains(e.target)) release();
    if (e.target !== canvas) dropHover();
  },
  {passive: true},
);
document.addEventListener('mouseout', (e) => !e.relatedTarget && clearAll());
addEventListener('blur', clearAll);
document.addEventListener('visibilitychange', () => document.hidden && clearAll());
addEventListener(
  'scroll',
  () => {
    if (tour.on) return;
    if (!kb && topicsEl.classList.contains('open') && !topicsEl.matches(':hover')) release();
    if (!canvas.matches(':hover')) dropHover();
  },
  {passive: true},
);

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
    rail.close();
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
      const r = (b.querySelector('.tick') || b).getBoundingClientRect();
      tx = r.left + r.width / 2;
      ty = r.top + r.height / 2;
      if (sinceStep > 0.9) {
        // the tour shows the outline the way a visitor would see it
        rail.open(true);
        rail.near(tour.y - topicsEl.getBoundingClientRect().top);
        rail.light(b);
      }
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
const SUGGEST =
  site.suggest ||
  [...concepts.terms]
    .sort((a, b) => b.w - a.w)
    .slice(0, 8)
    .map((x) => x.t);
suggestEl.innerHTML = SUGGEST.map((s) => `<button type="button">${esc(s)}</button>`).join('');
suggestEl.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) runQuery(b.textContent, true);
});

statusEl.textContent = 'Loading the course index…';
const search = await createSearch({concepts, data: DATA});
$('#stat-chunks').textContent = search.chunks.length.toLocaleString();
statusEl.textContent = '';

let mode = 'keyword';
let last = {q: '', res: []};
let page = 0;
const PER = 12; // results per page
// the pager sits under the list: ‹ 1 … 4 5 6 … 12 ›
const pagerEl = document.createElement('nav');
pagerEl.className = 'pager';
pagerEl.setAttribute('aria-label', 'Result pages');
pagerEl.hidden = true;
resultsEl.after(pagerEl);
const pageList = (n, cur) => {
  const want = new Set([0, n - 1, cur - 1, cur, cur + 1]);
  if (cur < 3) [1, 2, 3].forEach((i) => want.add(i));
  if (cur > n - 4) [n - 2, n - 3, n - 4].forEach((i) => want.add(i));
  const out = [];
  [...want].filter((i) => i >= 0 && i < n).sort((a, b) => a - b).forEach((i, k, a) => {
    if (k && i - a[k - 1] > 1) out.push(i - a[k - 1] === 2 ? i - 1 : null);
    out.push(i);
  });
  return out;
};
const KIND_LABEL = {
  lecture: 'Lecture',
  assignment: 'Assignment',
  'course-page': 'Course site',
  exam: 'Practice final',
  solution: 'Worked solution',
  notes: 'Notes',
  reading: 'Reading',
  other: 'Material',
  ...(site.kindLabels || {}),
};
// ---- what the search pulls from: categories (multi-select) and, under "Sources", every single
// document. One state: the set of selected documents. A category chip toggles all of its
// documents and shows "part" when only some are picked; nothing picked means everything.
const kindOf = (c) => (c.kind === 'solution' ? 'exam' : c.kind);
const FILTER = {lecture: 'Lectures', assignment: 'Assignments', 'course-page': 'Course site', exam: site.examFilterLabel || 'Practice finals', notes: 'Notes', reading: 'Readings', other: 'Other'};
const groups = Object.keys(FILTER)
  .map((k) => ({k, label: FILTER[k], docs: [...new Set(search.chunks.filter((c) => kindOf(c) === k).map((c) => c.doc))]}))
  .filter((g) => g.docs.length);
const docKey = (c) => `${kindOf(c)}|${c.doc}`;
const ALL = groups.flatMap((g) => g.docs.map((d) => `${g.k}|${d}`));
const sel = new Set(ALL);
// a course can start the search on some categories only (site.json "searchDefault")
if (site.searchDefault?.length) {
  const want = groups.filter((g) => site.searchDefault.includes(g.k));
  if (want.length) {
    sel.clear();
    want.forEach((g) => g.docs.forEach((d) => sel.add(`${g.k}|${d}`)));
  }
}
const sourcesEl = $('#sources');
// an empty selection (after Clear) also means everything, until something is ticked
const allOn = () => sel.size === 0 || sel.size === ALL.length;
const groupState = (g) => {
  const n = g.docs.filter((d) => sel.has(`${g.k}|${d}`)).length;
  return n === 0 ? 'off' : n === g.docs.length ? 'on' : 'part';
};
filtersEl.innerHTML =
  '<button type="button" data-kind="all" aria-pressed="true">All</button>' +
  groups.map((g) => `<button type="button" data-kind="${g.k}" aria-pressed="false">${esc(g.label)}</button>`).join('') +
  '<button type="button" class="src-toggle" id="src-toggle" aria-expanded="false" aria-controls="sources">Sources</button>';
sourcesEl.innerHTML =
  `<div class="src-grid">${groups
    .map(
      (g) => `<fieldset data-kind="${g.k}"><legend><label><input type="checkbox" data-group="${g.k}" /> ${esc(g.label)}</label></legend>${g.docs
        .map((d) => `<label class="src-doc"><input type="checkbox" value="${esc(`${g.k}|${d}`)}" /> <span>${esc(d)}</span><i></i></label>`)
        .join('')}</fieldset>`,
    )
    .join('')}</div><div class="src-foot"><span id="src-summary"></span><button type="button" data-act="all">Select all</button><button type="button" data-act="none">Clear</button></div>`;
filtersEl.querySelectorAll('button[data-kind]').forEach((b) => (b.dataset.label = b.textContent));

const syncFilters = (counts = {}, docCounts = {}, q = '') => {
  filtersEl.querySelectorAll('button[data-kind]').forEach((b) => {
    const k = b.dataset.kind;
    const st = k === 'all' ? (allOn() ? 'on' : 'off') : allOn() ? 'off' : groupState(groups.find((g) => g.k === k));
    b.classList.toggle('on', st === 'on');
    b.classList.toggle('part', st === 'part');
    b.setAttribute('aria-pressed', st === 'on' ? 'true' : st === 'part' ? 'mixed' : 'false');
    const n = k === 'all' ? counts.all || 0 : counts[k] || 0;
    b.innerHTML = `${esc(b.dataset.label)}${q ? `<span>${n}</span>` : ''}`;
  });
  const picked = allOn() ? 0 : sel.size;
  $('#src-toggle').innerHTML = `Sources${picked ? `<span>${picked}/${ALL.length}</span>` : ''}`;
  sourcesEl.querySelectorAll('input[data-group]').forEach((x) => {
    const st = groupState(groups.find((g) => g.k === x.dataset.group));
    x.checked = st === 'on';
    x.indeterminate = st === 'part';
  });
  sourcesEl.querySelectorAll('.src-doc input').forEach((x) => {
    x.checked = sel.has(x.value);
    x.parentElement.querySelector('i').textContent = q ? docCounts[x.value] || 0 : '';
  });
  $('#src-summary').textContent = sel.size === 0 ? 'Nothing ticked: searching everything' : allOn() ? `All ${ALL.length} sources` : `${sel.size} of ${ALL.length} sources`;
};

const render = () => {
  const {q, res} = last;
  const counts = {all: res.length};
  const docCounts = {};
  for (const r of res) {
    const c = search.chunks[r.id];
    counts[kindOf(c)] = (counts[kindOf(c)] || 0) + 1;
    docCounts[docKey(c)] = (docCounts[docKey(c)] || 0) + 1;
  }
  let filtered = allOn() ? res : res.filter((r) => sel.has(docKey(search.chunks[r.id])));
  if (mode === 'semantic') filtered = filtered.slice(0, 60); // nearest passages within the chosen sources
  syncFilters(counts, docCounts, q);
  if (!q) {
    resultsEl.innerHTML = '';
    statusEl.textContent = '';
    pagerEl.hidden = true;
    return;
  }
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  page = Math.min(page, pages - 1);
  const from = page * PER;
  const scope = allOn() ? '' : ` · in ${sel.size} of ${ALL.length} sources`;
  statusEl.textContent = filtered.length
    ? `${pages > 1 ? `${from + 1}–${Math.min(from + PER, filtered.length)} of ` : ''}${filtered.length} passages${scope} · ${mode === 'semantic' ? 'ranked by meaning' : 'ranked by keyword match'}`
    : allOn()
      ? `Nothing for “${q}”. ${mode === 'keyword' ? 'Try Semantic mode, which matches by meaning.' : 'Try a shorter phrase.'}`
      : `Nothing for “${q}” in the chosen sources. Add more under Sources, or pick All.`;
  resultsEl.innerHTML = filtered
    .slice(from, from + PER)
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
  pagerEl.hidden = pages < 2;
  pagerEl.innerHTML =
    pages < 2
      ? ''
      : `<button type="button" class="pg-step" data-page="${page - 1}" aria-label="Previous page"${page ? '' : ' disabled'}>‹</button>` +
        pageList(pages, page)
          .map((i) =>
            i === null
              ? '<span class="pg-gap" aria-hidden="true">…</span>'
              : `<button type="button" data-page="${i}" aria-label="Page ${i + 1}"${i === page ? ' aria-current="page"' : ''}>${i + 1}</button>`,
          )
          .join('') +
        `<button type="button" class="pg-step" data-page="${page + 1}" aria-label="Next page"${page < pages - 1 ? '' : ' disabled'}>›</button>`;
};
const setGroup = (k, on) => groups.find((g) => g.k === k).docs.forEach((d) => (on ? sel.add(`${k}|${d}`) : sel.delete(`${k}|${d}`)));
const changed = () => {
  page = 0;
  render();
};
filtersEl.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'src-toggle') {
    const open = sourcesEl.hidden;
    sourcesEl.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
    return;
  }
  const k = b.dataset.kind;
  if (k === 'all') ALL.forEach((x) => sel.add(x));
  else if (sel.size === ALL.length) {
    // from "everything", a category means "only this"
    sel.clear();
    setGroup(k, true);
  } else setGroup(k, groupState(groups.find((g) => g.k === k)) !== 'on');
  changed();
});
sourcesEl.addEventListener('change', (e) => {
  const x = e.target;
  if (x.dataset.group) setGroup(x.dataset.group, x.checked);
  else if (x.checked) sel.add(x.value);
  else sel.delete(x.value);
  changed();
});
sourcesEl.addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (!act) return;
  sel.clear();
  if (act === 'all') ALL.forEach((x) => sel.add(x));
  changed();
});
pagerEl.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-page]');
  if (!b || b.disabled || b.getAttribute('aria-current')) return;
  page = +b.dataset.page;
  render();
  // keep the reader at the top of the new page, and keep the keyboard on the pager
  if (statusEl.getBoundingClientRect().top < 0) statusEl.scrollIntoView({behavior: reduced ? 'auto' : 'smooth', block: 'start'});
  pagerEl.querySelector('[aria-current]')?.focus({preventScroll: true});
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
  page = 0;
  if (!q) {
    last = {q: '', res: []};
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

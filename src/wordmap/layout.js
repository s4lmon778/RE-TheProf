// Word layout: packs a figure's silhouette with course concepts the way a typographic portrait
// is set by hand. A few big words go on the brightest planes, smaller ones fill around them, and
// tiny ones mop up the gaps, some turned on their side. There is no picture underneath: each
// letter later takes its colour from the image, so the words alone carry the portrait.
// Pure and seeded: the same inputs always give the same slots.

export const rng = (seed) => {
  // mulberry32 (teardown kit/util.js)
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
};

/** Read a figure PNG into 256x256 alpha and luminance maps (Float32, 0..1, row 0 = top). */
export async function loadMask(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d', {willReadFrequently: true});
  g.drawImage(img, 0, 0, 256, 256);
  const d = g.getImageData(0, 0, 256, 256).data;
  const mask = new Float32Array(256 * 256);
  const lum = new Float32Array(256 * 256);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = d[i * 4 + 3] / 255;
    lum[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
  }
  return {mask, lum, image: img};
}

// Sizes are glyph heights in figure units (the figure spans 2). Big tiers are placed at random
// spots that favour bright skin; the small tiers sweep row by row so nothing is left empty.
// `flat` is the most tonal variation (std of luminance) a word may sit on: big type only goes
// on even planes, so eyes, glasses and mouths are drawn by the fine type around them.
const TIERS = [
  {h: 0.06, tries: 45, bright: 0.95, flat: 0.03, unique: true},
  {h: 0.042, tries: 200, bright: 0.8, flat: 0.04, unique: true},
  {h: 0.03, tries: 900, bright: 0.5, flat: 0.05},
  {h: 0.021, tries: 2600, bright: 0.15, flat: 0.07},
  {h: 0.015, scan: true},
  {h: 0.0115, scan: true},
  {h: 0.0088, scan: true},
]
// The layer beneath: fine type swept across the whole figure, ignoring the front words, so the
// gaps between them are filled with more of the picture one step further back.
export const UNDER_TIERS = [
  {h: 0.0125, scan: true},
  {h: 0.0092, scan: true},
];
/** The default figure when a course gives no image: an oval with a soft two-tone gradient. */
export function cloudFigure(accent = [94, 231, 255], second = [167, 139, 250]) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, `rgb(${accent})`);
  grad.addColorStop(0.55, 'rgb(226, 240, 255)');
  grad.addColorStop(1, `rgb(${second})`);
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(128, 128, 104, 86, 0, 0, Math.PI * 2);
  g.fill();
  const d = g.getImageData(0, 0, 256, 256).data;
  const mask = new Float32Array(256 * 256);
  const lum = new Float32Array(256 * 256);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = d[i * 4 + 3] / 255;
    lum[i] = 0.75;
  }
  return {mask, lum, image: c, cloud: true};
}

const G = 512; // occupancy grid over the figure square

/**
 * terms: [{i, aspect, w}] (aspect = glyph width / glyph height, w = weight 0..1)
 * Returns slots [{x, y, w, h, rot, term}] in figure space (x, y in [-1, 1], y up).
 * w is the word's length along its baseline, rot is 0 or ±π/2.
 */
// Options for a portrait (per figure in site.json "layout"): `edges` lays short words along the
// strongest contours first (rims, eyes, mouth, jaw) so the type itself draws the features; `flow`
// turns the larger words to follow the local contour; a smaller `gapK` packs the type tighter.
export function layoutFigure({mask, lum}, terms, {seed = 7, gapK = 0.16, vertical = 0.2, tiers = TIERS, flow = false, edges = false, edgeMin = 0.35} = {}) {
  const R = rng(seed);
  const cell = 2 / G;
  const ins = new Uint8Array(G * G);
  const lit = new Float32Array(G * G);
  let bx0 = G, bx1 = 0, by0 = G, by1 = 0;
  for (let gy = 0; gy < G; gy++)
    for (let gx = 0; gx < G; gx++) {
      const k = Math.floor((gy * 256) / G) * 256 + Math.floor((gx * 256) / G);
      if (mask[k] > 0.5) {
        ins[gy * G + gx] = 1;
        bx0 = Math.min(bx0, gx);
        bx1 = Math.max(bx1, gx);
        by0 = Math.min(by0, gy);
        by1 = Math.max(by1, gy);
      }
      lit[gy * G + gx] = lum[k];
    }
  const occ = new Uint8Array(G * G);
  const toG = (x, y) => [((x + 1) / 2) * G, ((1 - y) / 2) * G];
  // is the cell rectangle [x0,x1) x [y0,y1) inside the figure and still empty?
  const free = (x0, y0, x1, y1, stride = 1) => {
    x0 = Math.floor(x0);
    y0 = Math.floor(y0);
    x1 = Math.ceil(x1);
    y1 = Math.ceil(y1);
    if (x0 < 0 || y0 < 0 || x1 > G || y1 > G) return false;
    for (let y = y0; y < y1; y += stride) {
      const row = y * G;
      for (let x = x0; x < x1; x += stride) if (!ins[row + x] || occ[row + x]) return false;
    }
    // always test the far edges when striding
    if (stride > 1) for (let y = y0; y < y1; y++) if (!ins[y * G + x1 - 1] || occ[y * G + x1 - 1]) return false;
    return true;
  };
  // spread of luminance under a rectangle (sampled), to keep big words off detailed areas
  const spread = (x0, y0, x1, y1) => {
    let n = 0, sum = 0, sq = 0;
    const st = Math.max(1, Math.floor((y1 - y0) / 6));
    for (let y = Math.floor(y0); y < y1; y += st)
      for (let x = Math.floor(x0); x < x1; x += st) {
        const v = lit[y * G + x];
        n++;
        sum += v;
        sq += v * v;
      }
    const m = sum / n;
    return Math.sqrt(Math.max(0, sq / n - m * m));
  };
  const mark = (x0, y0, x1, y1) => {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(G, Math.ceil(y1)); y++)
      occ.fill(1, y * G + Math.max(0, Math.floor(x0)), y * G + Math.min(G, Math.ceil(x1)));
  };

  // ---- flow field: the structure tensor of the image's luminance, smoothed. Its tangent runs along
  // contours (the rim of the glasses, the jaw, the hairline); its coherence says how strongly.
  const gxA = new Float32Array(G * G), gyA = new Float32Array(G * G);
  for (let y = 1; y < G - 1; y++)
    for (let x = 1; x < G - 1; x++) {
      const L = (dx, dy) => lit[(y + dy) * G + x + dx];
      gxA[y * G + x] = L(1, -1) + 2 * L(1, 0) + L(1, 1) - L(-1, -1) - 2 * L(-1, 0) - L(-1, 1);
      gyA[y * G + x] = L(-1, 1) + 2 * L(0, 1) + L(1, 1) - L(-1, -1) - 2 * L(0, -1) - L(1, -1);
    }
  const sat = (f) => {
    const S = new Float64Array((G + 1) * (G + 1));
    for (let y = 0; y < G; y++) {
      let row = 0;
      for (let x = 0; x < G; x++) {
        row += f(y * G + x);
        S[(y + 1) * (G + 1) + x + 1] = S[y * (G + 1) + x + 1] + row;
      }
    }
    return (x0, y0, x1, y1) => S[y1 * (G + 1) + x1] - S[y0 * (G + 1) + x1] - S[y1 * (G + 1) + x0] + S[y0 * (G + 1) + x0];
  };
  const sXX = sat((k) => gxA[k] * gxA[k]), sYY = sat((k) => gyA[k] * gyA[k]), sXY = sat((k) => gxA[k] * gyA[k]);
  const mag = new Float32Array(G * G);
  for (let k = 0; k < G * G; k++) mag[k] = Math.hypot(gxA[k], gyA[k]);
  // world-space angle of the contour through a cell (grid y points down, world y up), and its coherence
  const tangent = (cx, cy, r = 7) => {
    const x0 = Math.max(0, Math.floor(cx - r)), y0 = Math.max(0, Math.floor(cy - r));
    const x1 = Math.min(G, Math.ceil(cx + r)), y1 = Math.min(G, Math.ceil(cy + r));
    const jxx = sXX(x0, y0, x1, y1), jyy = sYY(x0, y0, x1, y1), jxy = sXY(x0, y0, x1, y1);
    const grad = 0.5 * Math.atan2(2 * jxy, jxx - jyy); // gradient direction, grid coords
    let a = -(grad + Math.PI / 2); // along the contour, world coords
    while (a > Math.PI / 2) a -= Math.PI;
    while (a <= -Math.PI / 2) a += Math.PI;
    const coh = Math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / (jxx + jyy + 1e-6);
    return [a, coh, (jxx + jyy) / ((x1 - x0) * (y1 - y0))];
  };
  // a word box at any angle: half extents (hw, hh) in cells, centre (cx, cy), world angle a
  const rotCells = (cx, cy, hw, hh, a, fn) => {
    const c = Math.cos(a), s = Math.sin(a);
    const ex = Math.abs(c) * hw + Math.abs(s) * hh, ey = Math.abs(s) * hw + Math.abs(c) * hh;
    for (let y = Math.floor(cy - ey); y < Math.ceil(cy + ey); y++)
      for (let x = Math.floor(cx - ex); x < Math.ceil(cx + ex); x++) {
        const dx = x + 0.5 - cx, dy = -(y + 0.5 - cy); // world-up
        if (Math.abs(dx * c + dy * s) > hw || Math.abs(-dx * s + dy * c) > hh) continue;
        if (fn(x, y) === false) return false;
      }
    return true;
  };
  const freeRot = (cx, cy, hw, hh, a) =>
    rotCells(cx, cy, hw, hh, a, (x, y) => x >= 0 && y >= 0 && x < G && y < G && ins[y * G + x] && !occ[y * G + x]);
  const markRot = (cx, cy, hw, hh, a) => rotCells(cx, cy, hw, hh, a, (x, y) => void (x >= 0 && y >= 0 && x < G && y < G && (occ[y * G + x] = 1)));

  const pool = terms.map((t) => ({...t, pBig: 0.02 + t.w * t.w, pSmall: 0.15 + Math.pow(t.w, 1.6)}));
  const pickTerm = (big, maxLen, h, used) => {
    let tot = 0;
    for (const t of pool) if (t.aspect * h <= maxLen && !used?.has(t.i)) tot += big ? t.pBig : t.pSmall;
    if (tot === 0) return null;
    let r = R() * tot;
    for (const t of pool) {
      if (t.aspect * h > maxLen || used?.has(t.i)) continue;
      r -= big ? t.pBig : t.pSmall;
      if (r <= 0) return t;
    }
    return null;
  };

  const slots = [];
  const place = (x, y, len, h, rot, term, gap) => {
    const [cx, cy] = toG(x, y);
    const hw = (rot ? h : len) / 2 / cell + gap;
    const hh = (rot ? len : h) / 2 / cell + gap;
    mark(cx - hw, cy - hh, cx + hw, cy + hh);
    slots.push({x, y, w: len, h, rot, term});
  };

  // ---- contour words: short, fine words laid along the strongest edges first (rims, eyes, mouth,
  // jaw, hairline), each turned to follow the contour, so the features are drawn by the type itself
  if (edges) {
    const h = 0.0125;
    const gap = (h * gapK) / cell;
    const cand = [];
    for (let y = 2; y < G - 2; y += 2) for (let x = 2; x < G - 2; x += 2) if (ins[y * G + x] && mag[y * G + x] > edgeMin) cand.push(y * G + x);
    cand.sort((a, b) => mag[b] - mag[a]);
    for (const k of cand) {
      if (occ[k]) continue;
      const gx = k % G, gy = Math.floor(k / G);
      const [a, coh] = tangent(gx, gy, 4);
      if (coh < 0.45) continue;
      const t = pickTerm(false, h * 7, h);
      if (!t) continue;
      const len = t.aspect * h;
      const hw = len / 2 / cell + gap, hh = h / 2 / cell + gap;
      if (!freeRot(gx, gy, hw, hh, a)) continue;
      markRot(gx, gy, hw, hh, a);
      slots.push({x: (gx / G) * 2 - 1, y: 1 - (gy / G) * 2, w: len, h, rot: a, term: t.i});
    }
  }

  for (const tier of tiers) {
    const {h} = tier;
    const gap = (h * gapK) / cell;
    if (!tier.scan) {
      const used = tier.unique ? new Set() : null;
      for (let n = 0; n < tier.tries; n++) {
        const gx = bx0 + R() * (bx1 - bx0);
        const gy = by0 + R() * (by1 - by0);
        const k = Math.floor(gy) * G + Math.floor(gx);
        if (!ins[k] || occ[k]) continue;
        // bright planes (cheeks, forehead, Doraemon's white face) get the big type
        if (R() > 1 - tier.bright + tier.bright * Math.pow(lit[k], 1.3)) continue;
        let rot = h < 0.035 && R() < vertical ? (R() < 0.5 ? 1 : -1) * Math.PI / 2 : 0;
        if (flow) {
          // follow the local contour where there is one; level elsewhere
          const [a, coh, energy] = tangent(gx, gy, 10);
          rot = coh > 0.35 && energy > 0.004 ? a : rot;
        }
        const t = pickTerm(true, 2, h, used);
        if (!t) break;
        const len = t.aspect * h;
        if (rot !== 0 && Math.abs(Math.abs(rot) - Math.PI / 2) > 1e-6) {
          const hw0 = len / 2 / cell + gap, hh0 = h / 2 / cell + gap;
          if (!freeRot(gx, gy, hw0, hh0, rot)) continue;
          const pad = Math.max(hw0, hh0);
          if (spread(gx - pad * 0.7, gy - pad * 0.7, gx + pad * 0.7, gy + pad * 0.7) > tier.flat * 1.3) continue;
          markRot(gx, gy, hw0, hh0, rot);
          slots.push({x: (gx / G) * 2 - 1, y: 1 - (gy / G) * 2, w: len, h, rot, term: t.i});
          used?.add(t.i);
          continue;
        }
        const hw = (rot ? h : len) / 2 / cell + gap;
        const hh = (rot ? len : h) / 2 / cell + gap;
        if (!free(gx - hw, gy - hh, gx + hw, gy + hh, 2)) continue;
        if (spread(gx - hw + gap, gy - hh + gap, gx + hw - gap, gy + hh - gap) > tier.flat) continue;
        const x = (gx / G) * 2 - 1;
        const y = 1 - (gy / G) * 2;
        place(x, y, len, h, rot, t.i, gap);
        used?.add(t.i);
      }
      continue;
    }
    // sweep: rows of this height, words laid into every free run, like lines of type
    const hc = h / cell;
    const pitch = hc + gap * 2;
    for (let gy = by0 + pitch / 2 + R() * pitch * 0.5; gy < by1; gy += pitch) {
      const y0 = gy - hc / 2 - gap;
      const y1 = gy + hc / 2 + gap;
      let gx = bx0;
      while (gx < bx1) {
        while (gx < bx1 && !free(gx, y0, gx + 1, y1)) gx++;
        const xa = gx;
        while (gx < bx1 && free(gx, y0, gx + 1, y1)) gx++;
        let cur = xa + gap * (0.5 + R());
        for (;;) {
          const room = (gx - gap - cur) * cell;
          const t = pickTerm(false, room, h);
          if (!t) break;
          const len = t.aspect * h;
          const x = ((cur + len / 2 / cell) / G) * 2 - 1;
          place(x, 1 - (gy / G) * 2, len, h, 0, t.i, gap);
          cur += len / cell + gap * 2;
        }
      }
    }
  }
  // biggest first, then top to bottom: instance i pairs words of similar size in the two figures
  slots.sort((a, b) => b.h - a.h || b.y - a.y || a.x - b.x);
  return slots;
}

/**
 * The plain word map: every concept exactly once, sized by its weight, packed outward from the
 * centre along a spiral (the classic word-cloud placement), a few turned on their side.
 * Same slot format as layoutFigure.
 */
export function layoutCloud({mask}, terms, {seed = 7, hMin = 0.028, hMax = 0.105, gapK = 0.22, vertical = 0.12} = {}) {
  const R = rng(seed);
  const cell = 2 / G;
  const ins = new Uint8Array(G * G);
  for (let gy = 0; gy < G; gy++)
    for (let gx = 0; gx < G; gx++) ins[gy * G + gx] = mask[Math.floor((gy * 256) / G) * 256 + Math.floor((gx * 256) / G)] > 0.5 ? 1 : 0;
  const occ = new Uint8Array(G * G);
  const free = (x0, y0, x1, y1) => {
    x0 = Math.floor(x0);
    y0 = Math.floor(y0);
    x1 = Math.ceil(x1);
    y1 = Math.ceil(y1);
    if (x0 < 0 || y0 < 0 || x1 > G || y1 > G) return false;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (!ins[y * G + x] || occ[y * G + x]) return false;
    return true;
  };
  const slots = [];
  const order = [...terms].sort((a, b) => b.w - a.w || a.i - b.i);
  // a few big words, many small: the size follows the weight, flattened
  const ws = order.map((t) => t.w);
  const wmax = Math.max(...ws, 1e-6);
  for (const t of order) {
    let h = hMin + (hMax - hMin) * Math.pow(t.w / wmax, 1.4);
    // only the smaller words turn on their side; the headline words stay level
    const rot = h < 0.06 && t.aspect > 2 && R() < vertical ? (R() < 0.5 ? 1 : -1) * (Math.PI / 2) : 0;
    for (let shrink = 0; shrink < 5; shrink++, h *= 0.82) {
      const len = t.aspect * h;
      const gap = (h * gapK) / cell;
      const hw = (rot ? h : len) / 2 / cell + gap;
      const hh = (rot ? len : h) / 2 / cell + gap;
      const a0 = R() * Math.PI * 2;
      let placed = false;
      for (let k = 0; k < 4200; k++) {
        // sunflower spiral: covers the oval evenly, nearest the centre first
        const ang = a0 + k * 2.39996;
        const r = 2.3 * Math.sqrt(k); // grid cells
        const gx = G / 2 + Math.cos(ang) * r * 1.3;
        const gy = G / 2 + Math.sin(ang) * r;
        if (!free(gx - hw, gy - hh, gx + hw, gy + hh)) continue;
        for (let y = Math.floor(gy - hh); y < Math.ceil(gy + hh); y++) occ.fill(1, y * G + Math.floor(gx - hw), y * G + Math.ceil(gx + hw));
        slots.push({x: (gx / G) * 2 - 1, y: 1 - (gy / G) * 2, w: len, h, rot, term: t.i});
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  slots.sort((a, b) => b.h - a.h || b.y - a.y || a.x - b.x);
  return slots;
}

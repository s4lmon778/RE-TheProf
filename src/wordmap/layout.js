// Word layout: fills a figure's mask with rows of course concepts, like lines of type
// set inside a silhouette. Pure and seeded: the same inputs always give the same slots.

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

/** Read a figure PNG into a 256x256 alpha mask (Float32, 0..1, row 0 = top). */
export async function loadMask(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d', {willReadFrequently: true});
  g.drawImage(img, 0, 0, 256, 256);
  const d = g.getImageData(0, 0, 256, 256).data;
  const m = new Float32Array(256 * 256);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255;
  return {mask: m, image: img};
}

/**
 * terms: [{i, aspect, w}] (aspect = glyph width / glyph height, w = weight 0..1)
 * Returns slots [{x, y, w, h, term}] in figure space: x, y in [-1, 1], y up, sorted top to bottom.
 */
export function layoutFigure(mask, terms, {rows = 60, seed = 7, fill = 0.9} = {}) {
  const R = rng(seed);
  const lh = 2 / rows;
  const gh = lh * fill; // glyph height
  const gap = gh * 0.24;
  const at = (x, y) => {
    const px = Math.min(255, Math.max(0, Math.round((x * 0.5 + 0.5) * 255)));
    const py = Math.min(255, Math.max(0, Math.round((0.5 - y * 0.5) * 255)));
    return mask[py * 256 + px];
  };
  // importance-weighted picking; frequent concepts repeat more often
  const pool = terms.map((t) => ({...t, width: t.aspect * gh, p: 0.15 + Math.pow(t.w, 1.6)}));
  const minW = Math.min(...pool.map((t) => t.width));
  const pick = (room) => {
    let tot = 0;
    for (const t of pool) if (t.width <= room) tot += t.p;
    if (tot === 0) return null;
    let r = R() * tot;
    for (const t of pool) {
      if (t.width > room) continue;
      r -= t.p;
      if (r <= 0) return t;
    }
    return null;
  };

  const slots = [];
  const step = 2 / 256;
  for (let row = 0; row < rows; row++) {
    const y = 1 - (row + 0.5) * lh;
    // a column is usable when the mask covers the glyph's middle band
    const on = (x) => at(x, y) > 0.5 && at(x, y + gh * 0.3) > 0.35 && at(x, y - gh * 0.3) > 0.35;
    let x = -1;
    while (x < 1) {
      while (x < 1 && !on(x)) x += step;
      const xa = x;
      while (x < 1 && on(x)) x += step;
      const xb = x;
      let cur = xa + R() * gap;
      while (xb - cur >= minW) {
        const t = pick(xb - cur);
        if (!t) break;
        slots.push({x: cur + t.width / 2, y, w: t.width, h: gh, term: t.i});
        cur += t.width + gap;
      }
    }
  }
  return slots;
}

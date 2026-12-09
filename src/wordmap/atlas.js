import * as THREE from 'three';

/**
 * Every concept drawn once, white on transparent, into one mipmapped texture.
 * Set in condensed capitals, boxed tight to the cap height, so words pack edge to edge like
 * the type in a typographic portrait.
 */
export async function buildAtlas(words, {px = 58, family = '"Oswald Variable", "Inter Variable", sans-serif', size = 2048} = {}) {
  await document.fonts.load(`600 ${px}px ${family}`, 'ABC').catch(() => {});
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  // any course: shrink the type until every concept fits in one texture
  const fits = (f) => {
    g.font = `600 ${f}px ${family}`;
    const rowH = Math.ceil(f * 1.25) + 12;
    let x = 6, y = 6;
    for (const w of words) {
      const tw = Math.ceil(g.measureText(w.toUpperCase()).width);
      if (x + tw + 6 > size) {
        x = 6;
        y += rowH;
      }
      x += tw + 12;
    }
    return y + rowH <= size;
  };
  while (px > 20 && !fits(px)) px -= 4;
  const font = `600 ${px}px ${family}`;
  g.font = font;
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff';
  const m = g.measureText('HQ(');
  const asc = Math.ceil(m.actualBoundingBoxAscent) + 1;
  const desc = Math.ceil(Math.min(m.actualBoundingBoxDescent, asc * 0.12)) + 1;
  const boxH = asc + desc;
  const pad = 6;
  const rowH = boxH + pad * 2;
  let x = pad;
  let y = pad;
  const entries = [];
  for (const raw of words) {
    const w = raw.toUpperCase();
    const tw = Math.ceil(g.measureText(w).width);
    if (x + tw + pad > size) {
      x = pad;
      y += rowH;
    }
    if (y + rowH > size) throw new Error('atlas full');
    g.fillText(w, x, y + asc);
    entries.push({
      u0: x / size,
      u1: (x + tw) / size,
      v0: 1 - (y + boxH) / size,
      v1: 1 - y / size,
      aspect: tw / boxH,
    });
    x += tw + pad * 2;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return {texture: tex, entries};
}

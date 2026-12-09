import * as THREE from 'three';

/**
 * Every concept drawn once, white on transparent, into one mipmapped texture.
 * Set in condensed capitals, boxed tight to the cap height, so words pack edge to edge like
 * the type in a typographic portrait.
 */
export async function buildAtlas(words, {font = '600 58px "Oswald Variable", "Inter Variable", sans-serif', size = 2048} = {}) {
  await document.fonts.load(font, 'ABC').catch(() => {});
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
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

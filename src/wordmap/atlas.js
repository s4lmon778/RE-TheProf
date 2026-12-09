import * as THREE from 'three';

/** Every concept drawn once, white on transparent, into one mipmapped texture. */
export async function buildAtlas(words, {font = '700 44px "Space Grotesk Variable", "Inter Variable", sans-serif', size = 2048} = {}) {
  await document.fonts.load(font).catch(() => {});
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.font = font;
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff';
  const pad = 8;
  const glyphH = 44; // em box used for the quad height
  const rowH = 60;
  let x = pad;
  let y = pad;
  const entries = [];
  for (const w of words) {
    const tw = Math.ceil(g.measureText(w).width);
    if (x + tw + pad > size) {
      x = pad;
      y += rowH;
    }
    if (y + rowH > size) throw new Error('atlas full');
    // box: [x, y+4] .. [x+tw, y+4+glyphH*1.2]
    const top = y + 2;
    const h = Math.round(glyphH * 1.22);
    g.fillText(w, x, top + glyphH * 0.98);
    entries.push({
      u0: x / size,
      u1: (x + tw) / size,
      v0: 1 - (top + h) / size,
      v1: 1 - top / size,
      aspect: tw / h,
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

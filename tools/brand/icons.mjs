// Rasterise the logo into every browser icon. Needs Playwright with Chromium (a maintainer tool:
// the icons are committed, the site build never runs this).
//
//   NODE_PATH=<dir with playwright> node tools/brand/icons.mjs [--preview out.png]
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(ROOT, 'tools/brand/icon-src.svg'), 'utf8');
const uri = 'data:image/svg+xml;base64,' + Buffer.from(src).toString('base64');

// name, size, background (null = transparent), inset (fraction of the canvas around the mark)
const ICONS = [
  ['public/favicon-16.png', 16, null, 0],
  ['public/favicon-32.png', 32, null, 0],
  ['public/apple-touch-icon.png', 180, '#ffffff', 0.12],
  ['public/icon-192.png', 192, '#ffffff', 0.12],
  ['public/icon-512.png', 512, '#ffffff', 0.12],
  ['public/icon-maskable-512.png', 512, '#ffffff', 0.22],
];

const browser = await chromium.launch();
const page = await browser.newPage();
const shot = async (size, bg, inset) => {
  await page.setViewportSize({width: size, height: size});
  const m = Math.round(size * inset);
  await page.setContent(`<html><body style="margin:0;background:${bg || 'transparent'}"><img src="${uri}" style="display:block;width:${size - 2 * m}px;height:${size - 2 * m}px;margin:${m}px"></body></html>`);
  await page.waitForFunction(() => document.images[0].complete);
  return page.screenshot({omitBackground: !bg, type: 'png'});
};
const prev = process.argv.indexOf('--preview');
if (prev > 0) {
  await page.setViewportSize({width: 760, height: 300});
  const cells = [256, 64, 32, 16].map((s) => `<div style="text-align:center;font:12px sans-serif;color:#666"><img src="${uri}" width="${s}" height="${s}"><br>${s}px</div>`).join('');
  const darkUri = 'data:image/svg+xml;base64,' + readFileSync(join(ROOT, 'public/logo-light.svg')).toString('base64');
  await page.setContent(`<body style="margin:0;display:flex;gap:28px;align-items:flex-end;padding:20px;background:#fff">${cells}<div style="background:#05080f;padding:14px;border-radius:10px"><img src="${darkUri}" width="96" height="96"></div><div style="background:#35363a;padding:8px;border-radius:6px;display:flex;gap:8px;align-items:center;color:#ddd;font:12px sans-serif"><img src="${uri}" width="16" height="16">tab</div></body>`);
  await page.waitForTimeout(200);
  writeFileSync(process.argv[prev + 1], await page.screenshot());
} else {
  for (const [name, size, bg, inset] of ICONS) writeFileSync(join(ROOT, name), await shot(size, bg, inset));
  // favicon.ico: the 16 and 32 px PNGs packed into one ICO (PNG-in-ICO, supported everywhere)
  const pngs = [16, 32].map((s) => readFileSync(join(ROOT, `public/favicon-${s}.png`)));
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach((p, i) => {
    const s = [16, 32][i];
    const e = 6 + 16 * i;
    head.writeUInt8(s, e);
    head.writeUInt8(s, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(p.length, e + 8);
    head.writeUInt32LE(off, e + 12);
    off += p.length;
  });
  writeFileSync(join(ROOT, 'public/favicon.ico'), Buffer.concat([head, ...pngs]));
  console.log('wrote', ICONS.map((i) => i[0]).join(', '), 'and public/favicon.ico');
}
await browser.close();

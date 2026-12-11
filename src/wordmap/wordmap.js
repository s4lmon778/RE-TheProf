// The RE-TheDoraemonMan word map: every course concept, packed into a figure as a typographic
// portrait. There is no picture behind the type: each letter takes its colour from the image at
// its own spot, so from a distance the words are the portrait and up close you read the course. One input drives the shape: mix 0 = professor,
// 1 = Doraemon. Words travel between the two in a left-to-right wave with a curl of turbulence.
// Built on teardown kit rules: shader warm-up, bloom post stack, quality tiers that step down
// on slow frames, nothing dead-still, one accent that means something (the highlighted concept).
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {warmComposer} from './kit/warm.js';
import {buildAtlas} from './atlas.js';
import {CLOUD_UNDER, UNDER_TIERS, carve, cloudFigure, layoutCloud, layoutFigure, loadMask, rng} from './layout.js';

const SPAN = 0.42; // fraction of the slider each word spends travelling
const LENS_R = 0.28; // magnifier radius in figure units (the push scales with it)
const UNDER_Z = '0.16'; // how far the under-layer sits behind the front words
const TIERS = [
  {pr: 2, bloom: true},
  {pr: 1.5, bloom: true},
  {pr: 1, bloom: false},
];

const VERT = /* glsl */ `
attribute vec3 aA;      // figure A: x, y, glyph height   | dust: angle, radius, z
attribute vec3 aB;
attribute vec4 aUvA;    // atlas rect u0 v0 u1 v1
attribute vec4 aUvB;
attribute vec2 aWA;     // width, inFigure (1) or dust (0)
attribute vec2 aWB;
attribute vec4 aRnd;
attribute vec2 aTerm;   // term index in A, in B
attribute vec2 aRot;    // baseline angle in A, in B (0 or ±pi/2)
attribute vec2 aLay;    // under-layer (1) or front (0), in A, in B
uniform float uMix, uTime, uLens, uCloudA, uCloudB;
uniform vec2 uScale;
uniform vec2 uMouse;
uniform sampler2D uHi;
varying vec2 vUvA, vUvB, vFigA, vFigB;
varying float vE, vInA, vInB, vHi, vLens, vLay, vCloud;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}

vec3 dust(vec3 d, float r) {
  float a = d.x + uTime * (0.018 + 0.03 * r);
  return vec3(cos(a) * d.y * 1.05, sin(a) * d.y * 0.9, d.z);
}

void main() {
  float d = (1.0 - ${SPAN.toFixed(3)}) * clamp(0.72 * (aA.x * 0.5 + 0.5) * aWA.y + 0.28 * aRnd.x, 0.0, 1.0);
  float local = clamp((uMix - d) / ${SPAN.toFixed(3)}, 0.0, 1.0);
  float e = local * local * (3.0 - 2.0 * local);
  vE = e;
  vec3 pa = aWA.y > 0.5 ? vec3(aA.xy, -${UNDER_Z} * aLay.x * (1.0 - 0.6 * uCloudA)) : dust(aA, aRnd.y); // the cloud's gap words sit close behind
  vec3 pb = aWB.y > 0.5 ? vec3(aB.xy, -${UNDER_Z} * aLay.y * (1.0 - 0.6 * uCloudB)) : dust(aB, aRnd.z);
  float lay = mix(aLay.x, aLay.y, e);
  vLay = lay;
  vCloud = mix(uCloudA, uCloudB, e);
  vec3 p = mix(pa, pb, e);
  float hA = aWA.y > 0.5 ? aA.z : 0.022;
  float hB = aWB.y > 0.5 ? aB.z : 0.022;
  float h = mix(hA, hB, e);
  float w = mix(aWA.x, aWB.x, e);
  float rot = mix(aRot.x, aRot.y, e); // words turn while they fly

  // turbulence while travelling: strongest mid-flight
  float s = sin(3.14159 * local);
  vec2 curl = vec2(sin(p.y * 3.1 + aRnd.y * 6.283 + uTime * 0.7), cos(p.x * 2.7 + aRnd.z * 6.283 - uTime * 0.6));
  p.xy += curl * s * 0.32;
  p.z += s * (aRnd.w - 0.5) * 1.4;

  // always alive: a slow drift
  p.xy += vec2(sin(uTime * 0.9 + aRnd.x * 31.0), cos(uTime * 0.7 + aRnd.y * 29.0)) * 0.0022;

  // magnifier lens under the cursor: words grow and part to stay readable
  vec2 dv = p.xy - uMouse;
  float r = length(dv);
  float lens = uLens * (1.0 - smoothstep(0.0, ${LENS_R.toFixed(3)}, r));
  lens *= lens * (1.0 - lay); // the lens parts the front words and reveals the layer beneath
  p.xy += (r > 1e-4 ? dv / r : vec2(0.0)) * lens * ${(LENS_R * 0.55).toFixed(3)};
  p.z += lens * 0.35;
  // the smallest type grows most, so everything under the lens reads at about the same size
  float grow = 1.0 + lens * clamp(0.075 / h, 1.25, 3.2);
  float hiNow = mix(texture2D(uHi, vec2((aTerm.x + 0.5) / 256.0, 0.5)).r, texture2D(uHi, vec2((aTerm.y + 0.5) / 256.0, 0.5)).r, e);
  // only words in the figure pop, not the drifting background; the cloud's gap words light up almost as
  // much as its concepts, so a topic lights a whole patch of the cloud
  hiNow *= mix(aWA.y, aWB.y, e) * (1.0 - mix(0.6, 0.15, mix(uCloudA, uCloudB, e)) * lay);
  // highlighted concepts swell (less in the packed word cloud, where they would collide)...
  grow *= 1.0 + hiNow * mix(0.45, 0.3, mix(uCloudA, uCloudB, e));
  p.z += hiNow * 0.18;            // ...and lift toward the viewer
  vLens = lens;
  // angled and vertical words turn level when you look at them: under the magnifier, and when
  // highlighted (the hovered concept, its relatives, a topic), so every one reads left to right
  rot *= 1.0 - smoothstep(0.0, 0.55, max(lens * 1.6, hiNow));

  vec2 corner = position.xy;
  vec3 v = p + vec3(rot2(rot) * (corner * vec2(w, h) * grow), 0.0);
  vUvA = mix(aUvA.xy, aUvA.zw, corner + 0.5);
  vUvB = mix(aUvB.xy, aUvB.zw, corner + 0.5);
  vFigA = (pa.xy + rot2(aRot.x) * (corner * vec2(aWA.x, hA))) / uScale.x * 0.5 + 0.5;
  vFigB = (pb.xy + rot2(aRot.y) * (corner * vec2(aWB.x, hB))) / uScale.y * 0.5 + 0.5;
  vInA = aWA.y;
  vInB = aWB.y;
  float hiA = texture2D(uHi, vec2((aTerm.x + 0.5) / 256.0, 0.5)).r;
  float hiB = texture2D(uHi, vec2((aTerm.y + 0.5) / 256.0, 0.5)).r;
  vHi = mix(hiA, hiB, e) * mix(0.3, 1.0, mix(aWA.y, aWB.y, e));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(v, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D uAtlas, uFigA, uFigB;
uniform float uTime, uHiOn;
uniform vec2 uLift;
uniform vec3 uAccent;
varying vec2 vUvA, vUvB, vFigA, vFigB;
varying float vE, vInA, vInB, vHi, vLens, vLay, vCloud;

void main() {
  float g = mix(texture2D(uAtlas, vUvA).a, texture2D(uAtlas, vUvB).a, vE);
  if (g < 0.02) discard;
  g = smoothstep(0.0, 0.55, g); // thicken strokes once mipmaps thin them out
  vec4 fa = texture2D(uFigA, clamp(vFigA, 0.001, 0.999));
  vec4 fb = texture2D(uFigB, clamp(vFigB, 0.001, 0.999));
  float inA = vInA * fa.a;
  float inB = vInB * fb.a;
  float inside = mix(inA, inB, vE);
  float isFig = mix(vInA, vInB, vE);
  vec3 c = mix(fa.rgb, fb.rgb, vE);
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = clamp(mix(vec3(lum), c, 1.3), 0.0, 1.0);
  c = clamp((c - 0.45) * 1.12 + 0.45, 0.0, 1.0); // a touch more contrast so features separate
  // the type is the picture: true colour from the image, with the deepest shadows (hair, outlines)
  // lifted just enough to stay legible as dark ink against the night background
  float dark = pow(clamp(1.0 - lum, 0.0, 1.0), 1.6);
  // shadows (hair, glasses) get a brightness floor that keeps their hue, so they print as solid
  // dark ink instead of fading into the background
  float lt = lum + 0.3 * dark;
  vec3 hue = c / max(lum, 0.03);
  vec3 tone = mix(c, clamp(mix(vec3(lt), hue * lt, 0.5), 0.0, 1.0), dark * mix(uLift.x, uLift.y, vE));
  // a slow scan band sweeping down the figure (nothing dead-still)
  float yy = mix(vFigA.y, vFigB.y, vE);
  float band = exp(-pow((yy - (1.0 - fract(uTime * 0.075)) * 1.3 + 0.15) * 9.0, 2.0));
  tone += band * 0.07 * inside;
  vec3 col = mix(vec3(0.16, 0.3, 0.4), tone, isFig);
  col = mix(col, mix(uAccent, vec3(0.92, 0.99, 1.0), 0.25), vHi * 0.9);
  // ink follows the light: shadows sink into the black, lit planes stand out (like a printed
  // typographic portrait), which is what makes the features read
  float ink = mix(0.82, 1.0, smoothstep(0.04, 0.45, lum));
  float a = g * mix(0.12, smoothstep(0.05, 0.5, inside / max(isFig, 1e-3)) * ink, isFig);
  a *= mix(1.0, 0.22 + 0.78 * max(vHi, vLens), uHiOn); // everything else steps back
  a = max(a, g * vHi);
  // the under-layer sits back in the haze: dimmer, a little cooler, never blooming
  // (bright tones are pulled down most, so white areas don't bloom into solid blobs)
  float lit = dot(col, vec3(0.333));
  vec3 back = mix(vec3(0.07, 0.12, 0.17), col * mix(0.85, 0.5, smoothstep(0.3, 0.9, lit)), 0.68);
  // the layer beneath recedes; in the cloud only half as much, since it is part of the cloud's body
  float layK = vLay * (1.0 - 0.5 * vCloud);
  col = mix(col, back, layK * (1.0 - vHi));
  a *= mix(1.0, mix(0.55, 0.22, smoothstep(0.45, 0.85, lit)), layK);
  // near-white blows out under bloom (teardown rule): keep the paper-white areas below the threshold
  col = mix(col, col * 0.86, smoothstep(0.72, 0.95, dot(col, vec3(0.333))) * (1.0 - vHi));
  gl_FragColor = vec4(min(col, vec3(0.98)), a);
}`;

const BG_FRAG = /* glsl */ `
uniform float uTime;
uniform vec2 uRes;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  p.x *= uRes.x / uRes.y;
  float glow = exp(-dot(p - vec2(0.35, 0.05), p - vec2(0.35, 0.05)) * 1.1);
  vec3 col = vec3(0.008, 0.012, 0.024) + vec3(0.012, 0.04, 0.065) * glow;
  // dot grid that breathes
  vec2 q = vUv * uRes / 26.0;
  vec2 f = abs(fract(q) - 0.5);
  float dotm = 1.0 - smoothstep(0.0, 0.06, length(f));
  float pulse = 0.5 + 0.5 * sin(uTime * 0.6 + (vUv.x + vUv.y) * 6.0);
  col += vec3(0.08, 0.2, 0.28) * dotm * (0.18 + 0.25 * pulse) * (0.3 + 0.5 * glow);
  gl_FragColor = vec4(col, 1.0);
}`;

export async function createWordMap({canvas, concepts, figureA, figureB, scaleA = 1, scaleB = 1, liftA = 1, liftB = 1, layoutA = {}, layoutB = {}, accent = '#5ee7ff'}) {
  const terms = concepts.terms;
  const atlas = await buildAtlas(terms.map((t) => t.t));
  const tinfo = terms.map((t, i) => ({i, aspect: atlas.entries[i].aspect, w: t.w, topic: t.topic}));

  // a missing figure (null) is the plain scatter cloud; a single figure is used for both ends
  const load = (src) => (src ? loadMask(src) : Promise.resolve(cloudFigure()));
  const [ma, mb] = await Promise.all([load(figureA), load(figureB === undefined ? figureA : figureB)]);
  const topicOrder = Object.keys(concepts.topics || {});
  const lay = (fig, seed, x = {}) => (fig.cloud ? layoutCloud(fig, tinfo, {seed, topics: topicOrder}) : layoutFigure(fig, tinfo, {seed, ...x}));
  const slotsA = lay(ma, 11, layoutA);
  const slotsB = lay(mb, 23, layoutB);
  // a second, finer layer of words set back behind the portrait: it fills the gaps between the
  // front words with more of the picture and gives the figure depth (it shifts with the parallax)
  // (the cloud's layer fills only the gaps between its concepts, out to its bumpy edge)
  const under = (fig, seed, front) =>
    fig.cloud
      ? layoutFigure(carve(fig, front), tinfo, {seed, tiers: CLOUD_UNDER, gapK: 0.2, vertical: 0.18, even: true})
      : layoutFigure(fig, tinfo, {seed, tiers: UNDER_TIERS, gapK: 0.3, vertical: 0});
  const underA = under(ma, 41, slotsA);
  const underB = under(mb, 43, slotsB);
  // in the cloud, each small word takes a concept from the same topic as the big word beside it,
  // so hovering a topic lights its words together with a patch of small ones around each
  const byTopic = new Map();
  terms.forEach((t, i) => (byTopic.has(t.topic) ? byTopic.get(t.topic).push(i) : byTopic.set(t.topic, [i])));
  const patch = (fig, small, front, seed) => {
    if (!fig.cloud || byTopic.size < 2) return;
    const R2 = rng(seed);
    for (const s of small) {
      let best = null;
      let bd = Infinity;
      for (const f of front) {
        const d = (f.x - s.x) ** 2 + (f.y - s.y) ** 2;
        if (d < bd) (bd = d), (best = f);
      }
      if (!best) continue;
      // a concept of that topic about as long as the slot (at most as long, at least 60% of it)
      const fits = byTopic
        .get(terms[best.term].topic)
        .filter((i) => tinfo[i].aspect * s.h <= s.w + 1e-9 && tinfo[i].aspect * s.h >= 0.6 * s.w);
      if (!fits.length) continue;
      const i = fits[Math.floor(R2() * fits.length)];
      s.term = i;
      s.w = tinfo[i].aspect * s.h; // a shorter word, same centre: still clear of its neighbours
    }
  };
  patch(ma, underA, slotsA, 61);
  patch(mb, underB, slotsB, 67);
  const U = Math.max(underA.length, underB.length);
  const F = Math.max(slotsA.length, slotsB.length);
  const DUST = 420;
  const N = U + F + DUST;
  const pad = (a, n) => a.concat(new Array(n - a.length).fill(null));
  const allA = pad(underA, U).concat(pad(slotsA, F));
  const allB = pad(underB, U).concat(pad(slotsB, F));

  // ---------------------------------------------------------------- instance data
  const R = rng(5);
  const aA = new Float32Array(N * 3);
  const aB = new Float32Array(N * 3);
  const aUvA = new Float32Array(N * 4);
  const aUvB = new Float32Array(N * 4);
  const aWA = new Float32Array(N * 2);
  const aWB = new Float32Array(N * 2);
  const aRnd = new Float32Array(N * 4);
  const aTerm = new Float32Array(N * 2);
  const aRot = new Float32Array(N * 2);
  const aLay = new Float32Array(N * 2); // 1 = under-layer, per figure
  const dustTerm = () => {
    // dust prefers heavier concepts
    let t;
    do t = Math.floor(R() * terms.length);
    while (R() > 0.25 + terms[t].w);
    return t;
  };
  const fill = (slots, i, A, UV, W, T, ti) => {
    const s = slots[i];
    let term;
    if (s) {
      term = s.term;
      const sc = ti ? scaleB : scaleA; // a figure can be drawn larger than the unit square
      A.set([s.x * sc, s.y * sc, s.h * sc], i * 3);
      W.set([s.w * sc, 1], i * 2);
      aRot[i * 2 + ti] = s.rot;
      aLay[i * 2 + ti] = i < U ? 1 : 0;
    } else {
      term = dustTerm();
      const h = 0.022;
      const ang = R() * Math.PI * 2;
      const rad = 1.25 + R() * 0.75;
      A.set([ang, rad, -1.6 + R() * 2.0], i * 3);
      W.set([atlas.entries[term].aspect * h, 0], i * 2);
    }
    const e = atlas.entries[term];
    UV.set([e.u0, e.v0, e.u1, e.v1], i * 4);
    T[i * 2 + ti] = term;
  };
  for (let i = 0; i < N; i++) {
    fill(allA, i, aA, aUvA, aWA, aTerm, 0);
    fill(allB, i, aB, aUvB, aWB, aTerm, 1);
    aRnd.set([R(), R(), R(), R()], i * 4);
  }

  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const attr = (name, arr, n) => geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, n));
  attr('aA', aA, 3);
  attr('aB', aB, 3);
  attr('aUvA', aUvA, 4);
  attr('aUvB', aUvB, 4);
  attr('aWA', aWA, 2);
  attr('aWB', aWB, 2);
  attr('aRnd', aRnd, 4);
  attr('aTerm', aTerm, 2);
  attr('aRot', aRot, 2);
  attr('aLay', aLay, 2);
  geo.instanceCount = N;

  const hiData = new Uint8Array(256 * 4);
  const hiTex = new THREE.DataTexture(hiData, 256, 1, THREE.RGBAFormat);
  hiTex.needsUpdate = true;
  const figTex = (img) => {
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };

  const uniforms = {
    uMix: {value: 0},
    uTime: {value: 0},
    uLens: {value: 0},
    uCloudA: {value: ma.cloud ? 1 : 0},
    uScale: {value: new THREE.Vector2(scaleA, scaleB)},
    uLift: {value: new THREE.Vector2(liftA, liftB)},
    uCloudB: {value: mb.cloud ? 1 : 0},
    uMouse: {value: new THREE.Vector2(9, 9)},
    uHi: {value: hiTex},
    uHiOn: {value: 0},
    uAtlas: {value: atlas.texture},
    uFigA: {value: figTex(ma.image)},
    uFigB: {value: figTex(mb.image)},
    uAccent: {value: new THREE.Color(accent).convertSRGBToLinear()},
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const words = new THREE.Mesh(geo, mat);
  words.frustumCulled = false;

  // ---------------------------------------------------------------- stage (teardown stage3d pattern)
  const renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  const bgMat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: BG_FRAG,
    uniforms: {uTime: uniforms.uTime, uRes: {value: new THREE.Vector2(1, 1)}},
    depthWrite: false,
    depthTest: false,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bg.frustumCulled = false;
  bg.renderOrder = -1;
  scene.add(bg);
  const rig = new THREE.Group();
  rig.add(words);
  scene.add(rig);

  const target = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: 4});
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.4, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let tier = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700 ? 1 : 0;
  const view = {w: 1, h: 1, shift: 0};
  const resize = () => {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    const pr = Math.min(devicePixelRatio || 1, TIERS[tier].pr);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloom.enabled = TIERS[tier].bloom;
    bgMat.uniforms.uRes.value.set(w, h);
    camera.aspect = w / h;
    // wide screens: the figure sits right of the headline; narrow: centred
    const wide = w / h > 1.15 && w > 900;
    view.w = w;
    view.h = h;
    view.shift = wide ? -w * 0.165 : 0; // room for the headline on the left and the topic column on the right
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fillH = wide ? 0.8 : 0.7;
    const distH = 1 / fillH / t;
    const visW = wide ? 0.6 : 0.94;
    const distW = 1 / visW / (t * camera.aspect);
    view.dist = Math.max(distH, distW);
    camera.setViewOffset(w, h, view.shift, wide ? h * 0.02 : -h * 0.04, w, h);
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  // ---------------------------------------------------------------- pointer -> figure plane
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  const pointer = {x: 9, y: 9, on: 0, target: 0, sx: 0, sy: 0};
  const toFigure = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return {x: hit.x, y: hit.y, nx: ndc.x, ny: ndc.y};
  };

  /** CPU copy of the shader's travel so hover picks the word you see. */
  const progressOf = (i, mix) => {
    const ax = aWA[i * 2 + 1] > 0.5 ? aA[i * 3] : 0;
    const d = (1 - SPAN) * Math.min(1, Math.max(0, 0.72 * (ax * 0.5 + 0.5) * aWA[i * 2 + 1] + 0.28 * aRnd[i * 4]));
    const l = Math.min(1, Math.max(0, (mix - d) / SPAN));
    return l * l * (3 - 2 * l);
  };
  const pick = (fx, fy) => {
    const mix = uniforms.uMix.value;
    let best = -1;
    let bd = 1e9;
    for (let i = 0; i < N; i++) {
      const e = progressOf(i, mix);
      const inFig = e < 0.5 ? aWA[i * 2 + 1] : aWB[i * 2 + 1];
      if (inFig < 0.5 || (e > 0.05 && e < 0.95)) continue;
      const src = e < 0.5 ? aA : aB;
      const W = e < 0.5 ? aWA : aWB;
      // into the word's own frame (words can sit at any angle); an angled word under the pointer
      // is drawn level, so it is caught in either pose
      const ang = aRot[i * 2 + (e < 0.5 ? 0 : 1)];
      const ox = fx - src[i * 3];
      const oy = fy - src[i * 3 + 1];
      const hw = W[i * 2] / 2;
      const hh = src[i * 3 + 2] / 2;
      const box = (lx, ly) => Math.max(Math.abs(lx) - hw, 0) ** 2 + Math.max(Math.abs(ly) - hh, 0) ** 2;
      let dd = box(ox, oy);
      if (ang) dd = Math.min(dd, box(ox * Math.cos(ang) + oy * Math.sin(ang), -ox * Math.sin(ang) + oy * Math.cos(ang)));
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
    if (best < 0 || bd > 0.0004) return null;
    const e = progressOf(best, mix);
    return aTerm[best * 2 + (e < 0.5 ? 0 : 1)];
  };

  // ---------------------------------------------------------------- highlights
  const hiLevel = new Float32Array(256);
  const hiTarget = new Float32Array(256);
  const setHighlights = (indices) => {
    hiTarget.fill(0);
    for (const i of indices) if (i >= 0 && i < 256) hiTarget[i] = 1;
  };

  // ---------------------------------------------------------------- frame loop
  const state = {mix: 0, mixTarget: 0, running: true, time: 0, tween: null};
  let last = performance.now();
  const perf = {n: 0, sum: 0, slow: 0, age: 0};
  let warmed = false;
  warmComposer(renderer, composer, scene, camera)
    .catch(() => {})
    .finally(() => (warmed = true));

  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!state.running || !warmed) return;
    state.time += dt;
    // quality steps down after windows slower than ~45 fps (teardown live.js rule)
    if (tier < TIERS.length - 1) {
      perf.age += dt;
      if (perf.age > 0.4) {
        perf.sum += dt;
        perf.n++;
        if (perf.sum >= 0.5 && perf.n >= 6) {
          perf.slow = perf.sum / perf.n > 0.022 ? perf.slow + 1 : 0;
          perf.sum = 0;
          perf.n = 0;
          if (perf.slow >= (perf.age < 6 ? 1 : 2)) {
            tier++;
            resize();
            Object.assign(perf, {age: 0, slow: 0});
          }
        }
      }
    }
    const k = 1 - Math.exp(-dt / 0.12);
    if (state.tween) {
      const tw = state.tween;
      tw.t += dt;
      const x = Math.min(1, tw.t / tw.dur);
      const ez = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; // state-to-state easing
      state.mix = tw.from + (tw.to - tw.from) * ez;
      if (x >= 1) state.tween = null;
    } else {
      state.mix += (state.mixTarget - state.mix) * (1 - Math.exp(-dt / 0.18));
    }
    uniforms.uMix.value = state.mix;
    uniforms.uTime.value = state.time;
    pointer.on += (pointer.target - pointer.on) * k;
    uniforms.uLens.value = pointer.on;
    uniforms.uMouse.value.set(pointer.x, pointer.y);
    let any = 0;
    for (let i = 0; i < 256; i++) {
      hiLevel[i] += (hiTarget[i] - hiLevel[i]) * k;
      hiData[i * 4] = Math.round(hiLevel[i] * 255);
      any = Math.max(any, hiLevel[i]);
    }
    hiTex.needsUpdate = true;
    uniforms.uHiOn.value = any;
    // gentle parallax toward the pointer
    pointer.sx += ((pointer.target ? pointer.nx || 0 : Math.sin(state.time * 0.13) * 0.4) - pointer.sx) * (1 - Math.exp(-dt / 0.8));
    pointer.sy += ((pointer.target ? pointer.ny || 0 : Math.cos(state.time * 0.11) * 0.25) - pointer.sy) * (1 - Math.exp(-dt / 0.8));
    const yaw = pointer.sx * 0.16;
    const pitch = pointer.sy * 0.09;
    camera.position.set(Math.sin(yaw) * view.dist, Math.sin(pitch) * view.dist, Math.cos(yaw) * view.dist);
    camera.lookAt(0, 0, 0);
    composer.render();
  };
  requestAnimationFrame(frame);

  return {
    terms,
    count: N,
    get mix() {
      return state.mix;
    },
    get target() {
      return state.mixTarget;
    },
    get animating() {
      return !!state.tween;
    },
    /** Follow v closely (slider drag); immediate jumps there. */
    setMix(v, immediate = false) {
      state.tween = null;
      state.mixTarget = Math.min(1, Math.max(0, v));
      if (immediate) state.mix = state.mixTarget;
    },
    /** Glide to v as one eased wave (button snaps). */
    glideTo(v, dur = 2.6) {
      const to = Math.min(1, Math.max(0, v));
      state.mixTarget = to;
      state.tween = {from: state.mix, to, t: 0, dur: dur * Math.max(0.35, Math.abs(to - state.mix))};
    },
    /** Pointer in client coords; returns the hovered term index or null. */
    pointerAt(cx, cy) {
      const f = toFigure(cx, cy);
      if (!f) return null;
      pointer.x = f.x;
      pointer.y = f.y;
      pointer.nx = f.nx;
      pointer.ny = f.ny;
      pointer.target = 1;
      return pick(f.x, f.y);
    },
    pointerLeave() {
      pointer.target = 0;
    },
    /** Screen position of a figure-space point (for the tour cursor). */
    toScreen(x, y) {
      const v = new THREE.Vector3(x, y, 0).project(camera);
      const r = canvas.getBoundingClientRect();
      return {x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height};
    },
    /** Figure-space centre of one placement of a term in the current shape. */
    locate(term) {
      const useB = state.mixTarget > 0.5;
      const slots = useB ? slotsB : slotsA;
      const cands = slots.filter((s) => s.term === term);
      if (!cands.length) return null;
      cands.sort((a, b) => Math.abs(a.x) + Math.abs(a.y) - (Math.abs(b.x) + Math.abs(b.y)));
      return cands[0];
    },
    setHighlights,
    setRunning(v) {
      state.running = v;
      last = performance.now();
    },
    tier: () => tier,
  };
}

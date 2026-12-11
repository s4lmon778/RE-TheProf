// Exam-card page previews (PDF pages -> small WebP) and the semantic-search vectors.
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {availableParallelism, homedir} from 'node:os';
import {openPdf} from './extract.mjs';

const WIDTH = 360; // shown at about 180 px, so sharp on 2x screens

/** Render the given pages of a PDF; returns the written file names. Best effort: [] on failure. */
export async function renderThumbs(pdfPath, outDir, stem, pages = [1, 2]) {
  let createCanvas;
  try {
    ({createCanvas} = await import('@napi-rs/canvas'));
  } catch {
    return [];
  }
  mkdirSync(outDir, {recursive: true});
  const doc = await openPdf(pdfPath);
  const out = [];
  try {
    for (const n of pages) {
      if (n < 1 || n > doc.numPages) continue;
      const page = await doc.getPage(n);
      const vp = page.getViewport({scale: WIDTH / page.getViewport({scale: 1}).width});
      const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({canvas, canvasContext: ctx, viewport: vp}).promise;
      const name = `${stem}-p${n}.webp`;
      writeFileSync(join(outDir, name), await canvas.encode('webp', 78)); // pixels only: no PDF metadata
      out.push(name);
    }
  } finally {
    await doc.close();
  }
  return out;
}

// ---------------------------------------------------------------- semantic search vectors
// The same model and the same steps as the page's in-browser search (transformers.js,
// Xenova/all-MiniLM-L6-v2, q8, mean pooling, L2 norm), on the small WebAssembly ONNX runtime, so
// passage and query vectors share one space without a heavy native install.
const MODEL = 'Xenova/all-MiniLM-L6-v2';
const HUB = `https://huggingface.co/${MODEL}/resolve/main/`;
const FILES = ['tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'];

async function modelFiles(log) {
  const dir = join(homedir(), '.cache', 're-theprof', MODEL.replace('/', '--'));
  const out = {};
  for (const f of FILES) {
    const dest = join(dir, ...f.split('/'));
    if (!existsSync(dest)) {
      log?.(`  downloading ${f.split('/').pop()}…`);
      const r = await fetch(HUB + f);
      if (!r.ok) throw new Error(`Could not download the search model (${r.status} for ${f}). Check the internet connection and run again.`);
      mkdirSync(dirname(dest), {recursive: true});
      writeFileSync(dest + '.part', Buffer.from(await r.arrayBuffer()));
      renameSync(dest + '.part', dest);
    }
    out[f] = dest;
  }
  return out;
}

export async function embedChunks(chunks, outDir, onProgress = () => {}, log = null) {
  const files = await modelFiles(log);
  const {Tokenizer} = await import('@huggingface/tokenizers');
  const ort = await import('onnxruntime-web');
  ort.env.wasm.numThreads = Math.max(1, Math.min(4, availableParallelism() - 1));
  ort.env.logLevel = 'error';
  const cfg = JSON.parse(readFileSync(files['tokenizer_config.json'], 'utf8'));
  const tok = new Tokenizer(JSON.parse(readFileSync(files['tokenizer.json'], 'utf8')), cfg);
  const maxLen = cfg.model_max_length && cfg.model_max_length < 1e6 ? cfg.model_max_length : 512;
  const session = await ort.InferenceSession.create(readFileSync(files['onnx/model_quantized.onnx']), {executionProviders: ['wasm'], graphOptimizationLevel: 'all'});
  const DIM = 384;
  const out = new Int8Array(chunks.length * DIM);
  const B = 16;
  for (let i = 0; i < chunks.length; i += B) {
    const enc = chunks.slice(i, i + B).map((c) => tok.encode(`${c.doc}. ${c.title}. ${c.text}`.slice(0, 1400)).ids.slice(0, maxLen));
    const T = Math.max(...enc.map((e) => e.length));
    const n = enc.length;
    const ids = new BigInt64Array(n * T);
    const mask = new BigInt64Array(n * T);
    enc.forEach((e, b) => e.forEach((id, t) => ((ids[b * T + t] = BigInt(id)), (mask[b * T + t] = 1n))));
    const feeds = {input_ids: new ort.Tensor('int64', ids, [n, T]), attention_mask: new ort.Tensor('int64', mask, [n, T])};
    if (session.inputNames.includes('token_type_ids')) feeds.token_type_ids = new ort.Tensor('int64', new BigInt64Array(n * T), [n, T]);
    const res = await session.run(feeds);
    const h = res[session.outputNames[0]].data; // [n, T, 384]
    for (let b = 0; b < n; b++) {
      const v = new Float64Array(DIM);
      const len = enc[b].length;
      for (let t = 0; t < len; t++) for (let k = 0; k < DIM; k++) v[k] += h[(b * T + t) * DIM + k];
      let norm = 0;
      for (let k = 0; k < DIM; k++) norm += (v[k] /= len) ** 2;
      norm = Math.sqrt(norm) || 1;
      for (let k = 0; k < DIM; k++) out[(i + b) * DIM + k] = Math.max(-127, Math.min(127, Math.round((v[k] / norm) * 127)));
    }
    onProgress(Math.min(i + B, chunks.length), chunks.length);
  }
  await session.release?.();
  writeFileSync(join(outDir, 'embeddings.bin'), Buffer.from(out.buffer));
  writeFileSync(join(outDir, 'embeddings.json'), JSON.stringify({model: MODEL, dtype: 'q8', dim: DIM, count: chunks.length, scale: 127}));
}

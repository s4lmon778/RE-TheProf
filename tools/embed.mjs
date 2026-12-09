// Embeds every search chunk with the same small model the browser loads for semantic search,
// so query and document vectors live in one space. Usage: node tools/embed.mjs [dir] (default
// public/data). Output: <dir>/embeddings.bin
// (int8, L2-normalised, 384 dims per chunk, in chunks.json order) + embeddings.json (meta).
import {pipeline, env} from '@huggingface/transformers';
import {readFileSync, writeFileSync} from 'node:fs';

env.allowLocalModels = false;
const MODEL = 'Xenova/all-MiniLM-L6-v2';
const DIR = process.argv[2] || 'public/data';
const chunks = JSON.parse(readFileSync(`${DIR}/chunks.json`, 'utf8'));
const embed = await pipeline('feature-extraction', MODEL, {dtype: 'q8'});

const DIM = 384;
const out = new Int8Array(chunks.length * DIM);
const B = 32;
for (let i = 0; i < chunks.length; i += B) {
  const batch = chunks.slice(i, i + B).map((c) => `${c.doc}. ${c.title}. ${c.text}`.slice(0, 1400));
  const t = await embed(batch, {pooling: 'mean', normalize: true});
  const v = t.data;
  for (let j = 0; j < batch.length; j++)
    for (let k = 0; k < DIM; k++) out[(i + j) * DIM + k] = Math.max(-127, Math.min(127, Math.round(v[j * DIM + k] * 127)));
  process.stdout.write(`\r${Math.min(i + B, chunks.length)}/${chunks.length}`);
}
writeFileSync(`${DIR}/embeddings.bin`, Buffer.from(out.buffer));
writeFileSync(`${DIR}/embeddings.json`, JSON.stringify({model: MODEL, dtype: 'q8', dim: DIM, count: chunks.length, scale: 127}));
console.log('\nwrote', out.length, 'bytes');

// Course search: keyword (MiniSearch, fuzzy + prefix, concept aliases expanded) by default,
// semantic (MiniLM in the browser, cosine over precomputed chunk vectors) on demand.
import MiniSearch from 'minisearch';

const BASE = import.meta.env.BASE_URL;

const STOP = new Set('a an the and or of to in on for with by from as at is are was were be it its this that what why how when which who do does did can i you we not vs'.split(' '));

export async function createSearch({concepts, data = `${BASE}data/`}) {
  const chunks = await fetch(`${data}chunks.json`).then((r) => r.json());
  const mini = new MiniSearch({
    fields: ['title', 'text', 'doc'],
    storeFields: [],
    // every word of the query must match (filler words and one-letter fragments such as the "s" of
    // "Amdahl's" are ignored); prefix matching from 4 letters, typo tolerance from 5
    searchOptions: {
      boost: {title: 2.5, doc: 1.2},
      processTerm: (t) => (t.length < 2 || STOP.has(t.toLowerCase()) ? null : t.toLowerCase()),
      prefix: (t) => t.length >= 4,
      fuzzy: (t) => (t.length >= 5 ? 0.18 : 0),
      combineWith: 'AND',
    },
  });
  mini.addAll(chunks);

  // alias expansion: "KV cache" also finds "kv-cache", "RDDs" finds "RDD", etc.
  const aliasOf = new Map();
  for (const t of concepts.terms) {
    const names = [t.t, ...(t.aka || [])];
    for (const n of names) aliasOf.set(n.toLowerCase(), names);
  }

  let sem = null; // {embed, vecs, dim}
  let semLoading = null;
  const loadSemantic = (onProgress) => {
    if (sem) return Promise.resolve(sem);
    if (semLoading) return semLoading;
    semLoading = (async () => {
      const [{pipeline, env}, meta, buf] = await Promise.all([
        import('@huggingface/transformers'),
        fetch(`${data}embeddings.json`).then((r) => r.json()),
        fetch(`${data}embeddings.bin`).then((r) => r.arrayBuffer()),
      ]);
      env.allowLocalModels = false;
      // transformers.js points onnxruntime at cdn.jsdelivr.net; the same runtime is already in our build,
      // so clear the override and let it load from this site (one less third party).
      if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.wasmPaths = undefined;
      const embed = await pipeline('feature-extraction', meta.model, {
        dtype: meta.dtype,
        progress_callback: (p) => p.status === 'progress' && onProgress?.(p.progress / 100),
      });
      sem = {embed, vecs: new Int8Array(buf), dim: meta.dim};
      return sem;
    })();
    return semLoading;
  };

  const keyword = (q) => {
    const ql = q.trim().toLowerCase();
    const names = aliasOf.get(ql);
    // a known concept: any of its names, each matched as a whole phrase
    let res = names ? mini.search({combineWith: 'OR', queries: names.map((n) => ({combineWith: 'AND', queries: [n]}))}) : mini.search(q);
    if (!res.length) res = mini.search(q, {combineWith: 'OR'}); // nothing has every word: any word
    const phrases = (names || [ql]).filter((n) => n.includes(' ')).map((n) => n.toLowerCase());
    return res
      .map((r) => {
        const body = (chunks[r.id].title + ' ' + chunks[r.id].text).toLowerCase().replace(/\s+/g, ' ');
        const bonus = (phrases.some((p) => body.includes(p)) ? 4 : 1) * (chunks[r.id].kind === 'lecture' ? 1.25 : 1);
        return {id: r.id, score: r.score * bonus};
      })
      .sort((a, b) => b.score - a.score);
  };

  const semantic = async (q) => {
    const {embed, vecs, dim} = sem;
    const t = await embed(q, {pooling: 'mean', normalize: true});
    const v = t.data;
    const out = [];
    for (let i = 0; i < chunks.length; i++) {
      let s = 0;
      const o = i * dim;
      for (let k = 0; k < dim; k++) s += v[k] * vecs[o + k];
      out.push({id: i, score: s / 127});
    }
    return out.sort((a, b) => b.score - a.score); // the page filters by source, then keeps the nearest 60
  };

  /** Concepts mentioned by the query or by its top results (for the word map). */
  const conceptsFor = (q, results) => {
    const hits = new Set();
    const ql = q.toLowerCase();
    const texts = [ql, ...results.slice(0, 8).map((r) => (chunks[r.id].title + ' ' + chunks[r.id].text).toLowerCase())];
    concepts.terms.forEach((t, i) => {
      const names = [t.t, ...(t.aka || [])].map((n) => n.toLowerCase());
      if (names.some((n) => ql.includes(n) || n.includes(ql))) hits.add(i);
    });
    if (hits.size < 3)
      concepts.terms.forEach((t, i) => {
        if (texts.slice(1, 4).some((tx) => tx.includes(t.t.toLowerCase())) && t.w > 0.35) hits.add(i);
      });
    return [...hits].slice(0, 24);
  };

  return {
    chunks,
    keyword,
    semantic,
    loadSemantic,
    conceptsFor,
    get semanticReady() {
      return !!sem;
    },
  };
}

/** A snippet around the first matching query word, with matches wrapped in <mark>. */
export function snippet(text, q, len = 260) {
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  const words = q
    .toLowerCase()
    .split(/[^a-z0-9+#'\-]+/)
    .filter((w) => w.length > 1);
  const flat = text.replace(/\s+/g, ' ');
  const low = flat.toLowerCase();
  let at = -1;
  for (const w of [q.toLowerCase(), ...words]) {
    at = low.indexOf(w);
    if (at >= 0) break;
  }
  const start = Math.max(0, (at < 0 ? 0 : at) - len / 3);
  let s = flat.slice(start, start + len);
  s = (start > 0 ? '… ' : '') + esc(s) + (start + len < flat.length ? ' …' : '');
  if (words.length) {
    // (?<!&\w*): never highlight inside an escaped entity such as &amp; or &lt;
    const rx = new RegExp(`(?<!&\\w*)(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    s = s.replace(rx, '<mark>$1</mark>');
  }
  return s;
}

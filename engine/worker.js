'use strict';
// Offline translation. Runs Mozilla's Bergamot engine on language packs kept in this browser's storage.
// Packs are unmodified Firefox Translations models (MPL-2.0), fetched once from a fixed revision of a public mirror.
const REV = '6f6acd72c26975a06a8e61b72d1fbacbd184c23f';
const REPO = 'midudev/firefox-translations';
const STORE = 'omni-packs-1';
const treeUrl = pair => `https://huggingface.co/api/models/${REPO}/tree/${REV}/${pair}`;
const fileUrl = path => `https://huggingface.co/${REPO}/resolve/${REV}/${path}`;
const markUrl = pair => new URL('pack/' + pair, self.location).href; // written last, so a half-finished pack never counts

async function list(pair) {
  const box = await caches.open(STORE), u = treeUrl(pair);
  const hit = await box.match(u);
  if (hit) return hit.json();
  const r = await fetch(u);
  if (!r.ok) throw Error('download');
  const files = (await r.json()).filter(f => f.type === 'file').map(f => ({path: f.path, size: f.size, sha: f.lfs?.oid || ''}));
  await box.put(u, new Response(JSON.stringify(files)));
  return files;
}
async function size(pairs) {
  let n = 0;
  for (const p of pairs) for (const f of await list(p)) n += f.size;
  return n;
}
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function install(pairs, tell) {
  const box = await caches.open(STORE);
  const total = await size(pairs);
  let got = 0, last = 0;
  for (const pair of pairs) {
    for (const f of await list(pair)) {
      const u = fileUrl(f.path);
      if (await box.match(u)) { got += f.size; continue; }
      const r = await fetch(u);
      if (!r.ok || !r.body) throw Error('download');
      const buf = new Uint8Array(f.size); let at = 0;
      for (const rd = r.body.getReader();;) {
        const {done, value} = await rd.read();
        if (done) break;
        if (at + value.length > f.size) throw Error('damaged');
        buf.set(value, at); at += value.length; got += value.length;
        if (got - last > 300000) { last = got; tell({got, total}); }
      }
      if (at !== f.size || (f.sha && hex(await crypto.subtle.digest('SHA-256', buf)) !== f.sha)) throw Error('damaged');
      await box.put(u, new Response(buf));
    }
    await box.put(markUrl(pair), new Response('1'));
  }
  tell({got: total, total});
}

let engine, service;
const models = new Map(); // most recently used last
function start() {
  return engine ||= new Promise((ok, no) => {
    self.Module = {
      locateFile: f => new URL(f, self.location).href,
      onRuntimeInitialized() { service = new self.Module.BlockingService({cacheSize: 0}); ok(); },
      onAbort: () => no(Error('engine'))
    };
    try { importScripts('bergamot-translator-worker.js'); } catch (e) { no(e); }
  });
}
async function model(pair) {
  if (models.has(pair)) { const m = models.get(pair); models.delete(pair); models.set(pair, m); return m; }
  const box = await caches.open(STORE);
  if (!await box.match(markUrl(pair))) throw Error('missing');
  const M = self.Module, mem = {};
  let name = '';
  for (const f of await list(pair)) {
    const r = await box.match(fileUrl(f.path));
    if (!r) { await box.delete(markUrl(pair)); throw Error('missing'); }
    const bytes = new Int8Array(await r.arrayBuffer());
    const kind = f.path.split('/').pop().split('.')[0]; // model, lex, vocab, srcvocab or trgvocab
    if (kind === 'model') name = f.path;
    mem[kind] = new M.AlignedMemory(bytes.length, kind === 'model' ? 256 : 64);
    mem[kind].getByteArrayView().set(bytes);
  }
  const vocabs = new M.AlignedMemoryList();
  if (mem.vocab) vocabs.push_back(mem.vocab); else { vocabs.push_back(mem.srcvocab); vocabs.push_back(mem.trgvocab); }
  const config = ['beam-size: 1', 'normalize: 1.0', 'word-penalty: 0', 'max-length-break: 128', 'mini-batch-words: 1024',
    'workspace: 32', 'max-length-factor: 2.0', 'skip-cost: true', 'cpu-threads: 0', 'quiet: true', 'quiet-translation: true',
    'gemm-precision: ' + (name.endsWith('intgemm8.bin') ? 'int8shiftAll' : 'int8shiftAlphaAll'), 'alignment: soft', ''].join('\n');
  const m = new M.TranslationModel(config, mem.model, mem.lex, vocabs, null);
  models.set(pair, m);
  while (models.size > 4) { const [k, old] = models.entries().next().value; old.delete(); models.delete(k); }
  return m;
}
async function translate(text, pairs) {
  await start();
  const ms = []; for (const p of pairs) ms.push(await model(p));
  const M = self.Module, input = new M.VectorString(), opts = new M.VectorResponseOptions();
  input.push_back(text);
  opts.push_back({qualityScores: false, alignment: true, html: false});
  const res = ms.length > 1 ? service.translateViaPivoting(ms[0], ms[1], input, opts) : service.translate(ms[0], input, opts);
  const out = res.get(0).getTranslatedText();
  res.delete(); input.delete(); opts.delete();
  return out.trim();
}

let line = Promise.resolve(); // translations one at a time; downloads run alongside
onmessage = ({data: {id, type, ...a}}) => {
  const run = () => ({
    size: () => size(a.pairs),
    install: () => install(a.pairs, p => postMessage({id, progress: p})),
    translate: () => translate(a.text, a.pairs),
    warm: async () => { await start(); for (const p of a.pairs) await model(p); }
  })[type]();
  const job = type === 'size' || type === 'install' ? run() : (line = line.catch(() => {}).then(run));
  job.then(value => postMessage({id, value}), e => postMessage({id, error: e?.name === 'QuotaExceededError' ? 'full' : e?.message || String(e)}));
};

// Man's and woman's voices that run on the device: Supertonic 3 (Supertone Inc., OpenRAIL-M), one download for 31 languages.
let pipeline, installing = false;
// The library looks online for optional files each time it starts. Without internet those count as absent; everything it needs is stored by the install.
const online = self.fetch.bind(self);
self.fetch = async (u, o) => {
  const url = String(u?.url || u); if (!url.startsWith('http')) return online(u, o);
  const fixed = url.startsWith('https://cdn.jsdelivr.net/'), box = fixed && await caches.open('omni-voice-1'), hit = fixed && await box.match(url);
  if (hit) return hit;
  try {
    const r = await online(u, o); if (!fixed || !r.ok) return r;
    const whole = await r.arrayBuffer(), as = {headers: {'Content-Type': r.headers.get('content-type') || ''}};
    await box.put(url, new Response(whole, as)); return new Response(whole, as);
  }
  catch (e) { if (installing) throw e; return new Response('', {status: 404}); }
};
const CDN = 'https://cdn.jsdelivr.net/npm/', ORT = CDN + 'onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.asyncify.'; // the version this library is built for
const program = async () => { // kept on the phone, so the voices also start without internet
  if (pipeline) return;
  const local = async (u, type) => { const r = await fetch(u); if (!r.ok) throw Error('download'); return URL.createObjectURL(new Blob([await r.arrayBuffer()], {type})); };
  const [lib, mjs, wasm] = await Promise.all([local(CDN + '@huggingface/transformers@4.4.0/dist/transformers.min.js', 'text/javascript'), local(ORT + 'mjs', 'text/javascript'), local(ORT + 'wasm', 'application/wasm')]);
  const m = await import(lib);
  m.env.allowLocalModels = false; m.env.useWasmCache = false; m.env.backends.onnx.wasm.wasmPaths = {mjs, wasm};
  pipeline = m.pipeline;
};
const REPO = 'open-world-group/Supertonic-3-ONNX', REV = '0642207fc25f1a390cde0d7a4536de477d372b4a';
let tts, last = 0; const styles = {};
const load = tell => tts ||= program().then(() => pipeline('text-to-speech', REPO, {
  revision: REV, device: 'wasm',
  dtype: {text_encoder: 'fp32', latent_denoiser: 'q8', voice_decoder: 'fp32'},
  progress_callback: tell
})).catch(e => { tts = null; throw e; });
async function style(g) {
  const name = g === 'm' ? 'M1' : 'F1';
  if (styles[name]) return styles[name];
  const u = `https://huggingface.co/${REPO}/resolve/${REV}/voices/${name}.bin`, box = await caches.open('omni-voice-1');
  let r = await box.match(u);
  if (!r) { r = await fetch(u); if (!r.ok) throw Error('download'); await box.put(u, r.clone()); }
  return styles[name] = new Float32Array(await r.arrayBuffer());
}
function pieces(text, max) { // short pieces, so speech starts sooner
  const out = [];
  for (const s of text.match(/[^.!?؟。！？।]+[.!?؟。！？।]*\s*/g) || [text]) {
    let cur = '';
    for (const w of s.trim().length <= max ? [s.trim()] : s.trim().split(/(?<=[\s、，,])/)) {
      if (cur && (cur + w).length > max) { out.push(cur.trim()); cur = ''; }
      cur += w;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out.map(p => /[.!?؟。！？।,;:]$/.test(p) ? p : p + '.');
}
let line = Promise.resolve();
onmessage = ({data: {id, type, text, lang, g}}) => {
  if (type === 'stop') { last = id; return; }
  if (type === 'speak') last = id;
  line = line.catch(() => {}).then(async () => {
    try {
      installing = type === 'install'; if (installing) tts = null; // look at every file again, so nothing is left out
      const seen = {};
      const say = await load(p => { if (type === 'install' && p.status === 'progress') { seen[p.file] = p.loaded; postMessage({id, progress: Object.values(seen).reduce((a, b) => a + b, 0)}); } });
      if (type === 'install') { await style('m'); await style('f'); await (await caches.open('omni-voice-1')).put(new URL('voice/ready2', self.location), new Response('1')); }
      if (type === 'speak') {
        const speaker_embeddings = await style(g);
        for (const p of pieces(text, lang === 'ko' || lang === 'ja' ? 100 : 200)) {
          if (last !== id) break;
          const a = await say(`<${lang}>${p}</${lang}>`, {speaker_embeddings, num_inference_steps: 5, speed: 1.05});
          if (last === id) postMessage({id, audio: a.audio, rate: a.sampling_rate}, [a.audio.buffer]);
        }
      }
      postMessage({id, done: true});
    } catch (e) { postMessage({id, error: e?.message || String(e)}); }
  });
};

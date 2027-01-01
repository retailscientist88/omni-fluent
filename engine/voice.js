// Man's and woman's voices that run on the device: Supertonic 3 (Supertone Inc., OpenRAIL-M), one download for 31 languages.
let pipeline;
const program = async () => { // kept on the phone, so the voices also start without internet
  if (pipeline) return;
  const u = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/transformers.min.js', box = await caches.open('omni-voice-1');
  let r = await box.match(u); if (!r) { const f = await fetch(u); if (!f.ok) throw Error('download'); await box.put(u, f.clone()); r = f; }
  const m = await import(URL.createObjectURL(new Blob([await r.arrayBuffer()], {type: 'text/javascript'})));
  m.env.allowLocalModels = false; pipeline = m.pipeline;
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
      const seen = {};
      const say = await load(p => { if (type === 'install' && p.status === 'progress') { seen[p.file] = p.loaded; postMessage({id, progress: Object.values(seen).reduce((a, b) => a + b, 0)}); } });
      if (type === 'install') { await style('m'); await style('f'); await (await caches.open('omni-voice-1')).put(new URL('voice/ready', self.location), new Response('1')); }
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

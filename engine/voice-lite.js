// Small single-language voices that run on the device: Meta MMS-TTS (CC-BY-NC 4.0), one download per language.
import * as ort from 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
const Q = 'onnx/model_quantized.onnx', F = 'model.onnx', X = l => 'Xenova/mms-tts-' + l, Y = l => 'payam1394/traxlate-mms-tts-' + l, N = l => `naklitechie/mms-tts-${l}-ONNX`;
const VOICES = { // repository, fixed revision, model file
  ar: [X('ara'), 'e9dd80f91dcc6fb96b590806bb15421ec6d381c4', Q], hi: [X('hin'), '3fc18cc9d5ce10023fb0d22e8339e318fdcae9d9', Q],
  es: [X('spa'), '03f05a694412894ff930e9418fa05f52d66d6ad3', Q], fr: [X('fra'), 'c7aa283bf5b599d3c804e4accab07f6394a2b4ae', Q],
  de: [X('deu'), 'b95ad64a0715453237dc47ed873235a0024b4275', Q], pt: [X('por'), '0b60fe3ec9126a6b6158afac517198d756e55b87', Q],
  ru: [X('rus'), '4eae20fc9e3442ec4ad1254d7f703a8cbbbab692', Q], vi: [X('vie'), '7f40ca63bb6072ac57026210f2fea55242511214', Q],
  kn: ['onnx-community/mms-tts-kan-ONNX', 'cac3976902fe64861618432d00337d19e8c2ec61', Q],
  te: [N('te'), '5f2cbb59a19d1db4003a4a83f253166776d5577a', F],
  mr: [N('mr'), '96e4d4ed1f379ea1205aac504423b1b4ab6ebe95', F],
  gu: [N('gu'), 'cb47783e8dcd77946f725c4deffd9bb89cb4b168', F], ml: [N('ml'), '19ecf9bcb3dc8a1962d597edc830b13a6997da0a', F],
  fa: [Y('fas'), '6d67917677c9df260441575c25230ae3799f8a68', Q],
  tr: [Y('tur'), '32a99509b3fd590192551916370d3eb6fb692d71', Q],
  ur: [Y('urd'), '142d7f191c8df17a50eb4d2c75be6190af6b2a86', Q],
  id: [Y('ind'), '0129d3a400b90d51b598e7a46f10c9019aefdb5d', Q],
  th: [Y('tha'), '22ea28ad564dfb8f58f06ad7e22bf2d93b0b714a', Q],
  pl: [Y('pol'), 'ba59a2a4be5913fd1fa5faacedc269f0287ad354', Q],
  uk: [Y('ukr'), '333a99ddae50b4f64a76397fa566413c1ea195be', Q],
  nl: [Y('nld'), '91a9e90ae37b6f23c88d56df714fcd1a1b72b050', Q],
  bn: [Y('ben'), '106a9346fd6bd56bb1185c7870f0b83da12bb479', Q],
  ta: [Y('tam'), 'c5f6594ebfda402f40f2fef9a69bcb6af3b6ced5', Q],
  pa: [N('pa'), 'd025ec8d09091ee1832ac38d1c452a843e5b0ceb', F]
};
const DIGITS = { // these voices cannot read figures, so 25 is read as two five
  ar: 'صفر واحد اثنان ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة', hi: 'शून्य एक दो तीन चार पांच छह सात आठ नौ', ta: 'பூஜ்யம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது',
  te: 'సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది', bn: 'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয়', mr: 'शून्य एक दोन तीन चार पाच सहा सात आठ नऊ',
  gu: 'શૂન્ય એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ', ml: 'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത്', kn: 'ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು',
  pa: 'ਸਿਫ਼ਰ ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ', ur: 'صفر ایک دو تین چار پانچ چھ سات آٹھ نو', es: 'cero uno dos tres cuatro cinco seis siete ocho nueve',
  fr: 'zéro un deux trois quatre cinq six sept huit neuf', de: 'null eins zwei drei vier fünf sechs sieben acht neun', pt: 'zero um dois três quatro cinco seis sete oito nove',
  fa: 'صفر یک دو سه چهار پنج شش هفت هشت نه', th: 'ศูนย์ หนึ่ง สอง สาม สี่ ห้า หก เจ็ด แปด เก้า', tr: 'sıfır bir iki üç dört beş altı yedi sekiz dokuz',
  id: 'nol satu dua tiga empat lima enam tujuh delapan sembilan', pl: 'zero jeden dwa trzy cztery pięć sześć siedem osiem dziewięć', uk: "нуль один два три чотири п'ять шість сім вісім дев'ять", nl: 'nul een twee drie vier vijf zes zeven acht negen',
  ru: 'ноль один два три четыре пять шесть семь восемь девять', vi: 'không một hai ba bốn năm sáu bảy tám chín'
};
const STORE = 'omni-lite-1', mark = l => new URL('lite/' + l, self.location).href;
async function get(l, file, size, tell) {
  const [repo, rev] = VOICES[l], u = `https://huggingface.co/${repo}/resolve/${rev}/${file}`, box = await caches.open(STORE);
  const hit = await box.match(u); if (hit) return hit;
  const r = await fetch(u); if (!r.ok) throw Error('download ' + r.status);
  const chunks = []; let n = 0, last = 0;
  for (const rd = r.body.getReader();;) {
    const {done, value} = await rd.read(); if (done) break;
    chunks.push(value); n += value.length;
    if (tell && n - last > 400000) { last = n; tell({got: n, total: size || +r.headers.get('content-length') || 0}); }
  }
  const want = +r.headers.get('content-length');
  if (!r.headers.get('content-encoding') && want && want !== n) throw Error('download cut short');
  await box.put(u, new Response(new Blob(chunks)));
  return box.match(u);
}
const open = new Map();
async function voice(l, tell) {
  if (open.has(l)) return open.get(l);
  const file = VOICES[l][2];
  const vocab = await (await get(l, 'vocab.json')).json(), conf = await (await get(l, 'tokenizer_config.json')).json();
  const model = await get(l, file, file === Q ? 38e6 : 114e6, tell);
  await (await caches.open(STORE)).put(mark(l), new Response('1'));
  const session = await ort.InferenceSession.create(new Uint8Array(await model.arrayBuffer()), {executionProviders: ['wasm']});
  const rate = (await (await get(l, 'config.json')).json()).sampling_rate || 16000;
  for (const [k, v] of open) { open.delete(k); v.session.release().catch(() => {}); } // one voice in memory at a time
  const v = {session, vocab, conf, rate}; open.set(l, v); return v;
}
function ids(text, l, {vocab, conf}) {
  let t = text.normalize('NFC').replace(/\p{Nd}/gu, d => { // any script's figures to 0-9
    let z = d.codePointAt(0); while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && (d.codePointAt(0) - z) < 9) z--; return String(d.codePointAt(0) - z); });
  if (!('5' in vocab) && DIGITS[l]) { const w = DIGITS[l].split(' '); t = t.replace(/\d/g, d => ` ${w[d]} `); }
  if (conf.do_lower_case !== false) t = t.toLowerCase();
  const out = [];
  for (const c of t.replace(/\s+/g, ' ').trim()) if (c in vocab) { if (conf.add_blank !== false) out.push(0); out.push(vocab[c]); }
  if (conf.add_blank !== false) out.push(0);
  return out;
}
const pieces = t => (t.match(/[^.!?؟।۔,،;:\n]+[.!?؟।۔,،;:]*/g) || [t]).reduce((a, p) => { const z = a.length - 1; if (z >= 0 && (a[z] + p).length < 90) a[z] += p; else a.push(p); return a; }, []);
let line = Promise.resolve(), last = 0;
onmessage = ({data: {id, type, text, lang}}) => {
  if (type === 'stop') { last = id; return; }
  if (type === 'speak') last = id;
  line = line.catch(() => {}).then(async () => {
    try {
      if (type === 'speak' && last !== id) return postMessage({id, done: true});
      const v = await voice(lang, progress => postMessage({id, progress}));
      if (type === 'speak') for (const p of pieces(text)) {
        if (last !== id) break;
        const a = ids(p, lang, v); if (a.length < 3) continue;
        const r = await v.session.run({input_ids: new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]), attention_mask: new ort.Tensor('int64', new BigInt64Array(a.length).fill(1n), [1, a.length])});
        const audio = Float32Array.from((r.waveform || Object.values(r)[0]).data);
        if (last === id) postMessage({id, audio, rate: v.rate}, [audio.buffer]);
      }
      postMessage({id, done: true});
    } catch (e) { postMessage({id, error: e?.message || String(e)}); }
  });
};

// Small single-language voices that run on the device: Meta MMS-TTS (CC-BY-NC 4.0), one download per language.
// Everything a voice needs, the program that runs it included, is stored on the phone by its first download.
const STORE = 'omni-lite-1', ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
async function kept(u, size, tell) {
  const box = await caches.open(STORE), hit = await box.match(u); if (hit) return hit;
  const r = await fetch(u, {mode: 'cors', credentials: 'omit'}); if (!r.ok) throw Error('download ' + r.status);
  const chunks = []; let n = 0, last = 0;
  for (const rd = r.body.getReader();;) {
    const {done, value} = await rd.read(); if (done) break;
    chunks.push(value); n += value.length;
    if (tell && n - last > 400000) { last = n; tell({got: n, total: Math.max(size || 0, n)}); }
  }
  const want = +r.headers.get('content-length');
  if (!r.headers.get('content-encoding') && want && want !== n) throw Error('download cut short');
  await box.put(u, new Response(new Blob(chunks)));
  return box.match(u);
}
let ort, starting;
const engine = () => starting ||= (async () => {
  const local = async (f, type) => URL.createObjectURL(new Blob([await (await kept(ORT + f)).arrayBuffer()], {type}));
  const [main, glue, wasm] = await Promise.all([local('ort.wasm.min.mjs', 'text/javascript'), local('ort-wasm-simd-threaded.mjs', 'text/javascript'), local('ort-wasm-simd-threaded.wasm', 'application/wasm')]);
  ort = await import(main);
  ort.env.wasm.wasmPaths = {mjs: glue, wasm};
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
})().catch(e => { starting = null; throw e; });
const Q = 'onnx/model_quantized.onnx', F = 'model.onnx', X = l => 'Xenova/mms-tts-' + l, Y = l => 'payam1394/traxlate-mms-tts-' + l, N = l => `naklitechie/mms-tts-${l}-ONNX`, B = l => `bernettorlando/mms-tts-${l}-ONNX-q8`, W = 'willwade/mms-tts-multilingual-models-onnx', W1 = '4f49fc254f11ddb0e35fbf25b6e48b04463a6779';
const VOICES = { // repository, fixed revision, model file
  ar: [X('ara'), 'e9dd80f91dcc6fb96b590806bb15421ec6d381c4', Q], hi: [X('hin'), '3fc18cc9d5ce10023fb0d22e8339e318fdcae9d9', Q],
  es: [X('spa'), '03f05a694412894ff930e9418fa05f52d66d6ad3', Q], fr: [X('fra'), 'c7aa283bf5b599d3c804e4accab07f6394a2b4ae', Q],
  de: [X('deu'), 'b95ad64a0715453237dc47ed873235a0024b4275', Q], pt: [X('por'), '0b60fe3ec9126a6b6158afac517198d756e55b87', Q],
  ru: [X('rus'), '4eae20fc9e3442ec4ad1254d7f703a8cbbbab692', Q], vi: [X('vie'), '7f40ca63bb6072ac57026210f2fea55242511214', Q],
  kn: ['onnx-community/mms-tts-kan-ONNX', 'cac3976902fe64861618432d00337d19e8c2ec61', Q],
  he: [W, W1, 'heb/model.onnx', 'heb/tokens.txt'], ca: [W, W1, 'cat/model.onnx', 'cat/tokens.txt'],
  is: ['starsimpson/mms-tts-isl', 'b0af3ed969f385f46679e026fe7caa853e81e0d2', 'onnx/model.onnx'], eu: ['starsimpson/mms-tts-eus', '3ed75382daa15c0578ef61ab1dcc7bea45b88a31', 'onnx/model.onnx'],
  ms: [B('zlm'), '1838122d4d993f72ae5e3783157a073c0b42900f', Q], fil: [B('tgl'), '2ae826830901841c31f3738b2c65281484db9578', Q], sw: [B('swh'), '855ca1d309616d5c8ab1a71dae82274ef9ecb4f7', Q],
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
// Mandarin: two Piper voices (Xiao Ya: non-commercial; Chao Wen: CC0) packaged by sherpa-onnx, with a word list that gives the pinyin.
const ZH = {
  f: ['csukuangfj2/vits-piper-zh_CN-xiao_ya-medium-int8', 'c8fb5de2a0fc365031013688c39238402c88e3ab', 'zh_CN-xiao_ya-medium.onnx'],
  m: ['csukuangfj2/vits-piper-zh_CN-chaowen-medium-int8', '19375e11252db7afffa04181e114adab3db4219b', 'zh_CN-chaowen-medium.onnx']
};
const DIGITS = { // these voices cannot read figures, so 25 is read as two five
  ar: 'صفر واحد اثنان ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة', hi: 'शून्य एक दो तीन चार पांच छह सात आठ नौ', ta: 'பூஜ்யம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது',
  te: 'సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది', bn: 'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয়', mr: 'शून्य एक दोन तीन चार पाच सहा सात आठ नऊ',
  gu: 'શૂન્ય એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ', ml: 'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത്', kn: 'ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು',
  pa: 'ਸਿਫ਼ਰ ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ', ur: 'صفر ایک دو تین چار پانچ چھ سات آٹھ نو', es: 'cero uno dos tres cuatro cinco seis siete ocho nueve',
  fr: 'zéro un deux trois quatre cinq six sept huit neuf', de: 'null eins zwei drei vier fünf sechs sieben acht neun', pt: 'zero um dois três quatro cinco seis sete oito nove',
  fa: 'صفر یک دو سه چهار پنج شش هفت هشت نه', th: 'ศูนย์ หนึ่ง สอง สาม สี่ ห้า หก เจ็ด แปด เก้า', tr: 'sıfır bir iki üç dört beş altı yedi sekiz dokuz',
  id: 'nol satu dua tiga empat lima enam tujuh delapan sembilan', pl: 'zero jeden dwa trzy cztery pięć sześć siedem osiem dziewięć', uk: "нуль один два три чотири п'ять шість сім вісім дев'ять", nl: 'nul een twee drie vier vijf zes zeven acht negen',
  he: 'אפס אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע', ca: 'zero un dos tres quatre cinc sis set vuit nou', is: 'núll einn tveir þrír fjórir fimm sex sjö átta níu', eu: 'zero bat bi hiru lau bost sei zazpi zortzi bederatzi',
  ms: 'kosong satu dua tiga empat lima enam tujuh lapan sembilan', fil: 'sero isa dalawa tatlo apat lima anim pito walo siyam', sw: 'sifuri moja mbili tatu nne tano sita saba nane tisa',
  ru: 'ноль один два три четыре пять шесть семь восемь девять', vi: 'không một hai ba bốn năm sáu bảy tám chín'
};
const mark = l => new URL('lite/' + l, self.location).href;
const link = (v, f) => `https://huggingface.co/${v[0]}/resolve/${v[1]}/${f}`;
const SIZE = {[Q]: 38e6, [F]: 114e6};
const open = new Map();
async function start(key, make) { // one voice in memory at a time
  if (open.has(key)) return open.get(key);
  const v = await make(); await engine();
  v.session = await ort.InferenceSession.create(new Uint8Array(await v.model.arrayBuffer()), {executionProviders: ['wasm']}); v.model = null;
  for (const [k, o] of open) { open.delete(k); o.session.release().catch(() => {}); }
  open.set(key, v); return v;
}
const lines = async r => (await r.text()).split(/\r?\n/);
async function voice(l, tell, g) {
  if (l === 'zh') return start('zh-' + g, async () => {
    const v = ZH[g], model = await kept(link(v, v[2]), 19e6, tell), tokens = {}, words = new Map();
    for (const x of await lines(await kept(link(v, 'tokens.txt')))) { const c = x.lastIndexOf(' '); if (c > 0) tokens[x.slice(0, c)] = +x.slice(c + 1); }
    for (const x of await lines(await kept(link(ZH.f, 'lexicon.txt')))) { const c = x.indexOf(' '); if (c > 0) words.set(x.slice(0, c), x.slice(c + 1).trim()); }
    return {kind: 'zh', model, tokens, words, rate: 22050};
  });
  return start(l, async () => {
    const v = VOICES[l], model = await kept(link(v, v[2]), SIZE[v[2]] || 114e6, tell);
    if (v[3]) { // the sherpa-onnx layout
      const vocab = {}; for (const x of await lines(await kept(link(v, v[3])))) { const m = /^(.*) (\d+)$/u.exec(x); if (m) vocab[m[1] || ' '] = +m[2]; }
      return {kind: 'sherpa', model, vocab, conf: {}, rate: 16000};
    }
    const vocab = await (await kept(link(v, 'vocab.json'))).json(), conf = await (await kept(link(v, 'tokenizer_config.json'))).json();
    return {kind: 'mms', model, vocab, conf, rate: (await (await kept(link(v, 'config.json'))).json()).sampling_rate || 16000};
  });
}
// Figures in Chinese: 25 -> 二十五, 2026年 and long numbers digit by digit, 50% -> 百分之五十
const HAN = [...'零一二三四五六七八九'], each = n => [...n].map(d => HAN[d]).join('');
function han(n) {
  n = n.replace(/^0+(?=\d)/, ''); if (n.length > 12) return each(n);
  const four = s => { let o = '', gap = false; [...s].forEach((d, i) => { const u = ['', '十', '百', '千'][s.length - 1 - i]; if (d === '0') gap = !!o; else { if (gap) o += '零'; gap = false; o += HAN[d] + u; } }); return o; };
  let o = ''; for (let k = Math.ceil(n.length / 4) - 1; k >= 0; k--) { const s = n.slice(Math.max(0, n.length - 4 * (k + 1)), n.length - 4 * k), t = four(s); if (t) o += (o && s[0] === '0' ? '零' : '') + t + ['', '万', '亿'][k]; }
  return (o || '零').replace(/^一十/, '十');
}
function chinese(text, {tokens, words}) {
  const t = text.normalize('NFKC').replace(/(\d),(?=\d{3})/g, '$1').replace(/(\d{4})(?=\s*年)/g, each).replace(/(\d+)[:：](\d{2})/g, (_, h, m) => han(h) + '点' + (+m ? (m[0] === '0' ? '零' : '') + han(m) + '分' : ''))
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '百分之$1').replace(/\d+(?:\.\d+)?/g, x => { const [a, b] = x.split('.'); return (a.length > 7 && !b ? each(a) : han(a)) + (b ? '点' + each(b) : ''); });
  const out = [1], put = k => { if (k in tokens) out.push(tokens[k]); };
  for (let i = 0; i < t.length;) {
    let n = Math.min(8, t.length - i); while (n > 0 && !words.has(t.slice(i, i + n))) n--;
    if (n) { words.get(t.slice(i, i + n)).split(' ').forEach(put); i += n; continue; }
    const c = t[i++]; if (/[,.!?;:、。…—]/.test(c) && out.length > 1) { put(c); put('_'); }
  }
  return out.length > 1 ? [...out, 2] : [];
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
const pieces = t => (t.match(/[^.!?؟।۔,،;:。！？，；\n]+[.!?؟।۔,،;:。！？，；]*/g) || [t]).reduce((a, p) => { const z = a.length - 1; if (z >= 0 && (a[z] + p).length < 90) a[z] += p; else a.push(p); return a; }, []);
let line = Promise.resolve(), last = 0;
const whole = a => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]), one = n => new ort.Tensor('int64', BigInt64Array.of(BigInt(n)), [1]), few = (...a) => new ort.Tensor('float32', Float32Array.from(a), [a.length]);
async function say(v, p, l) {
  const a = v.kind === 'zh' ? chinese(p, v) : ids(p, l, v); if (a.length < 3) return null;
  const feed = v.kind === 'zh' ? {input: whole(a), input_lengths: one(a.length), scales: few(.5, 1, .6)}
    : v.kind === 'sherpa' ? {x: whole(a), x_length: one(a.length), noise_scale: few(.667), length_scale: few(1), noise_scale_w: few(.8)}
    : {input_ids: whole(a), attention_mask: whole(a.map(() => 1))};
  const r = await v.session.run(Object.fromEntries(Object.entries(feed).filter(([k]) => v.session.inputNames.includes(k))));
  return Float32Array.from((r.waveform || r.output || r.y || Object.values(r)[0]).data);
}
onmessage = ({data: {id, type, text, lang, g}}) => {
  if (type === 'stop') { last = id; return; }
  if (type === 'speak') last = id;
  line = line.catch(() => {}).then(async () => {
    try {
      if (type === 'remove') {
        const box = await caches.open(STORE); await box.delete(mark(lang));
        for (const v of lang === 'zh' ? [ZH.f, ZH.m] : [VOICES[lang]]) for (const q of await box.keys()) if (q.url.startsWith(link(v, lang === 'zh' ? '' : v[3] ? v[2].split('/')[0] : ''))) await box.delete(q);
        return postMessage({id, done: true});
      }
      if (type === 'speak' && last !== id) return postMessage({id, done: true});
      const tell = progress => postMessage({id, progress}), both = lang === 'zh' && type === 'install';
      if (both) await voice(lang, p => tell({got: p.got, total: 39e6}), 'm');
      const v = await voice(lang, both ? p => tell({got: p.got + 19e6, total: 39e6}) : tell, g === 'm' && !both ? 'm' : 'f');
      if (type === 'install' || lang !== 'zh') await (await caches.open(STORE)).put(mark(lang), new Response('1')); // only when every part is here and it has started
      if (type === 'speak') for (const p of pieces(text)) {
        if (last !== id) break;
        const audio = await say(v, p, lang);
        if (audio && last === id) postMessage({id, audio, rate: v.rate}, [audio.buffer]);
      }
      postMessage({id, done: true});
    } catch (e) { postMessage({id, error: e?.message || String(e)}); }
  });
};

// The account, the screens, and talking with other phones. app.js does the listening, translating and speaking.
const APP = 'GeoLingo'; // the name people see: change it here, in index.html, manifest.webmanifest and android/app/src/main/res/values/strings.xml
const SB = 'https://ofwwrrzsrsmvvxeghlnz.supabase.co', SBKEY = 'sb_publishable_QmDhTjyJ2ThXS9Zs4DURJg_7Dx4bbEn'; // made to be public: the database rules protect the data
const HOMEPAGE = 'https://geolingo.org/';
const SUPPORT = ''; // the tip page, such as https://ko-fi.com/name. Empty: no button. Website only, because Google Play does not allow such links in apps.
if (SUPPORT && !window.Native) document.querySelectorAll('.coffee').forEach(a => { a.href = SUPPORT; a.hidden = false; });
document.title = APP; document.querySelectorAll('.brand').forEach(e => { e.textContent = APP; });
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const keep = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const kept = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 4200); }
function choose(title, text, options) { // options: [label, value, class]
  return new Promise(ok => {
    const d = $('#ask'); $('#askTitle').textContent = title; $('#askText').textContent = text; $('#askBtns').textContent = '';
    for (const [label, value, cls] of options) $('#askBtns').append(el('button', {textContent: label, className: cls || '', value}));
    d.onclose = () => ok(d.returnValue); d.returnValue = ''; d.showModal();
  });
}

// ---- Account ----
let session = kept('omni-session'), profile = kept('omni-profile');
let refreshing = null;
function setSession(d) {
  session = d && d.access_token ? {a: d.access_token, r: d.refresh_token, until: Date.now() + (d.expires_in || 3600) * 1000, id: d.user?.id || session?.id, email: d.user?.email || session?.email} : null;
  if (!session || !lockOn()) return keep('omni-session', session);
  keep('omni-session', null); // with fingerprint sign-in the way back in is sealed in the phone's secure storage, not kept here
  if (!NATIVE.bioStore(JSON.stringify({r: session.r, id: session.id}))) { keep('geolingo-finger', null); keep('omni-session', session); }
}
// ---- Fingerprint sign-in (Android app) ----
const canLock = () => { try { return !!NATIVE?.bioReady?.(); } catch { return false; } };
const lockOn = () => !!(NATIVE?.bioStore && kept('geolingo-finger'));
let bioWait = null;
nlisten.bio = m => { const w = bioWait; bioWait = null; w?.(m); };
const bioOpen = () => new Promise(ok => { bioWait?.({}); bioWait = ok; NATIVE.bioOpen(APP, 'Use your fingerprint to continue'); });
async function unlockApp() {
  $('#finger').disabled = true; $('#authNote').textContent = '';
  const m = await bioOpen(); $('#finger').disabled = false;
  if (!m.text) {
    if (m.error === 'gone') { keep('geolingo-finger', null); $('#finger').hidden = true; $('#authNote').textContent = "This phone's fingerprints changed. Sign in with your password."; }
    else if (m.error) $('#authNote').textContent = 'Fingerprint not recognised. Try again, or use your password.';
    return;
  }
  const d = JSON.parse(m.text);
  session = {a: '', r: d.r, id: d.id, until: 0}; // a fresh pass is fetched when internet is needed
  if (profile) { useProfile(); paintHome(); show('home'); enterQuietly(); } else enter();
}
function lockScreen() { authMode(false); $('#finger').hidden = false; show('auth'); }
$('#finger').onclick = unlockApp;
async function setLock(on) {
  if (!on) { keep('geolingo-finger', null); NATIVE.bioForget(); keep('omni-session', session); return true; }
  if (!NATIVE.bioStore(JSON.stringify({r: session.r, id: session.id}))) { toast('Fingerprint is not available on this phone.'); return false; }
  const m = await bioOpen(); // prove it works before relying on it
  if (!m.text) { NATIVE.bioForget(); return false; }
  keep('geolingo-finger', 1); keep('omni-session', null); toast('Fingerprint sign-in is on.'); return true;
}
$('#fingerOn').onchange = async e => { e.target.disabled = true; e.target.checked = await setLock(e.target.checked) ? e.target.checked : !e.target.checked; e.target.disabled = false; };
async function authCall(path, body, token) {
  const r = await fetch(SB + '/auth/v1/' + path, {method: 'POST', headers: {apikey: SBKEY, 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body || {})});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(d.error_code || d.msg || d.error || 'error'), {status: r.status});
  return d;
}
async function token() {
  if (!session) throw Error('signed out');
  if (session.until - Date.now() > 60000) return session.a;
  refreshing ||= authCall('token?grant_type=refresh_token', {refresh_token: session.r}).then(setSession).catch(e => {
    if (e.status === 400 || e.status === 401 || e.status === 403) { signedOut('Please sign in again.'); }
    throw e;
  }).finally(() => { refreshing = null; });
  await refreshing; return session.a;
}
async function db(path, {method = 'GET', body, headers} = {}) {
  const r = await fetch(SB + '/rest/v1/' + path, {method, headers: {apikey: SBKEY, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json', ...headers}, body: body && JSON.stringify(body)});
  const t = await r.text(); const d = t ? JSON.parse(t) : null;
  if (!r.ok) throw Error(d?.message || 'error ' + r.status);
  return d;
}
const rpc = (name, body = {}) => db('rpc/' + name, {method: 'POST', body});
function signedOut(t) {
  report = owner = null; $('#oList').textContent = '';
  if (syncing()) dropKey(); keep('geolingo-sync', null); // a key that lives in the account leaves with it
  leaveChat(); stopNear(); stopLive(); setSession(null); profile = null; keep('omni-profile', null); links = [];
  if (lockOn()) { NATIVE.bioForget(); keep('geolingo-finger', null); } $('#finger').hidden = true;
  S.log = []; save(); authMode(false); show('auth'); $('#authNote').textContent = t || '';
}
let signUp = true;
function authMode(up) {
  signUp = up; $('#authGo').textContent = up ? 'Create account' : 'Sign in'; $('#authSwap').textContent = up ? 'I already have an account' : 'Create a new account';
  $('#forgot').hidden = up; $('#password').autocomplete = up ? 'new-password' : 'current-password'; $('#authNote').textContent = '';
}
$('#authSwap').onclick = () => authMode(!signUp);
$('#authForm').onsubmit = async e => {
  e.preventDefault();
  const email = $('#email').value.trim(), password = $('#password').value, say = t => { $('#authNote').textContent = t; };
  $('#authGo').disabled = true; say(signUp ? 'Creating your account…' : 'Signing in…');
  try {
    if (signUp) {
      const r = await fetch(SB + '/functions/v1/signup', {method: 'POST', headers: {apikey: SBKEY, 'Content-Type': 'application/json'}, body: JSON.stringify({email, password})});
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        return say({exists: 'This email already has an account. Sign in instead.', email: 'Check the email address.', password: 'Choose a longer, less common password.', wait: 'Too many new accounts from here. Try again later.'}[d.error] || 'That did not work. Try again in a minute.');
      }
    }
    setSession(await authCall('token?grant_type=password', {email, password}));
    $('#password').value = ''; say(''); keep('geolingo-known', 1); await enter();
  } catch (x) { say(!navigator.onLine || x instanceof TypeError ? 'You need internet to sign in.' : x.status === 429 ? 'Too many tries. Wait a minute.' : 'The email or password is not right.'); }
  finally { $('#authGo').disabled = false; }
};
$('#forgot').onclick = async () => {
  const email = $('#email').value.trim(); if (!email) { $('#authNote').textContent = 'Type your email first.'; return; }
  try { await authCall('recover?redirect_to=' + encodeURIComponent(HOMEPAGE), {email}); $('#authNote').textContent = 'If this email has an account, a reset link is on its way.'; }
  catch { $('#authNote').textContent = 'The reset email could not be sent. Try again later.'; }
};
// Google: shown once it is switched on in Supabase
const BACK = NATIVE ? 'omnifluent://auth' : HOMEPAGE;
fetch(SB + '/auth/v1/settings', {headers: {apikey: SBKEY}}).then(r => r.json()).then(d => { $('#google').hidden = !d.external?.google; }).catch(() => {});
$('#google').onclick = async () => {
  const v = [...crypto.getRandomValues(new Uint8Array(48))].map(x => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[x & 63]).join('');
  keep('omni-pkce', v);
  const c = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const u = `${SB}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(BACK)}&code_challenge=${c}&code_challenge_method=s256`;
  NATIVE ? NATIVE.openUrl(u) : location.assign(u);
};
async function cameBack(url) { // from Google, or from a password reset email
  const u = new URL(url), code = u.searchParams.get('code'), hash = new URLSearchParams(u.hash.slice(1)), v = kept('omni-pkce');
  if (!NATIVE && (code || hash.get('access_token') || hash.get('error'))) history.replaceState(null, '', u.pathname);
  try {
    if (code && v) { setSession(await authCall('token?grant_type=pkce', {auth_code: code, code_verifier: v})); keep('omni-pkce', null); return true; }
    if (hash.get('type') === 'recovery' && hash.get('access_token')) {
      const a = hash.get('access_token'), user = await (await fetch(SB + '/auth/v1/user', {headers: {apikey: SBKEY, Authorization: 'Bearer ' + a}})).json();
      setSession({access_token: a, refresh_token: hash.get('refresh_token'), expires_in: +hash.get('expires_in'), user}); newPassword = true; return true;
    }
  } catch { $('#authNote').textContent = 'Signing in did not finish. Try again.'; }
  return false;
}
// ---- First session on this phone: offer the fingerprint ----
let welcoming = false;
async function welcome() {
  if (welcoming || !session || !profile || $('#splash:not(.off)')) return; // under the splash it waits: the splash calls it when it ends
  welcoming = true; try { sendCount(); await greet(); await syncKey(); } finally { welcoming = false; }
}
async function greet() {
  if (canLock() && !lockOn() && !kept('geolingo-asked-finger')) {
    keep('geolingo-asked-finger', 1);
    if (await choose('Sign in with your fingerprint?', 'Next time, open GeoLingo with a touch instead of a password.', [['Use fingerprint', 'yes', 'main'], ['Not now', '']]) === 'yes') await setLock(true);
  }
}
function openKey() {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('#ksNote').textContent = ''; $('#ksHand').hidden = true; $('#keyPop').showModal(); $('#keyPop').scrollTop = 0;
}
$('#keyGuide').onclick = openKey;
$('#ksLater').onclick = () => $('#keyPop').close();
// ---- Counting sentences: only the number, sent in small batches, kept on the phone while offline ----
window.countOne = () => { if (!session) return; const c = kept('geolingo-count'), n = (c?.id === session.id ? c.n : 0) + 1; keep('geolingo-count', {id: session.id, n}); if (n >= 5) sendCount(); };
let counting = false;
async function sendCount() {
  const c = kept('geolingo-count'); if (counting || !session || c?.id !== session.id || !c.n || !navigator.onLine) return;
  counting = true;
  try { await rpc('add_sentences', {n: c.n}); const now = kept('geolingo-count'); if (now?.id === c.id) keep('geolingo-count', {id: c.id, n: Math.max(0, now.n - c.n)}); } catch {} // still there for next time
  counting = false;
}
addEventListener('online', sendCount); document.addEventListener('visibilitychange', sendCount);
// ---- Owner view ----
let owner = null, report = null; // owner: {id, yes}, asked once per sign-in
async function checkOwner() {
  $('#ownerBtn').hidden = !(owner?.id === session?.id && owner?.yes);
  if (owner?.id === session?.id) return;
  const id = session?.id; try { owner = {id, yes: await rpc('am_owner') === true}; } catch { return; }
  $('#ownerBtn').hidden = !(session?.id === id && owner.yes);
}
const count = n => Number(n || 0).toLocaleString(), day = t => new Date(t).toLocaleDateString([], {day: 'numeric', month: 'short', year: 'numeric'});
async function openOwner() {
  show('owner'); $('#oFind').value = ''; $('#oList').textContent = ''; $('#oNote').textContent = 'Loading…';
  try { await sendCount(); report = await rpc('owner_report'); } catch { $('#oNote').textContent = 'Could not load. Check your internet.'; return; }
  $('#oUsers').textContent = count(report.users); $('#oWeek').textContent = count(report.week); $('#oAll').textContent = count(report.sentences); paintReport();
}
function paintReport() {
  if (!report) return;
  const q = $('#oFind').value.trim().toLowerCase(), id = q.replace(/-/g, ''), list = report.people.filter(p => !q || (p.name || '').toLowerCase().includes(q) || (id && (p.code || '').toLowerCase().includes(id)));
  $('#oList').textContent = ''; $('#oNote').textContent = list.length ? '' : 'Nobody found.';
  for (const p of list) $('#oList').append(el('li', {className: 'orow'}, el('span', {}, el('b', {textContent: p.name || 'No profile yet'}), el('small', {textContent: `${p.code ? pretty(p.code) + '. ' : ''}Joined ${day(p.joined)}.${p.last ? ` Last used ${day(p.last)}.` : ''}`})), el('strong', {textContent: count(p.sentences), title: 'Sentences'})));
}
$('#ownerBtn').onclick = openOwner; $('#oFind').oninput = paintReport; $('#ownerBack').onclick = () => openYou(false);
// ---- The key in the account: encrypted there, so the app and the website share one set-up ----
// kept('geolingo-sync'): 1 the key follows the account, 0 it stays here, null not asked yet
const syncing = () => kept('geolingo-sync') === 1;
window.keyChanged = async k => { // pasted or removed on this device
  if (!session) return;
  if (k && kept('geolingo-sync') == null) keep('geolingo-sync', 1);
  if (!syncing()) return;
  try { await rpc('save_key', {k}); } catch { toast(k ? 'Saved on this phone. It could not reach your account.' : 'Removed here. It could not reach your account.'); if (k) keep('geolingo-sync', null); }
  paintSync();
};
window.paintSync = () => { $('#syncRow').hidden = !session || !aiKey; $('#syncKey').checked = syncing(); };
$('#syncKey').onchange = async e => {
  const on = e.target.checked; e.target.disabled = true;
  try { await rpc('save_key', {k: on ? aiKey : ''}); keep('geolingo-sync', on ? 1 : 0); toast(on ? 'Smart mode now works wherever you sign in.' : 'The key is now only on this device.'); }
  catch { toast('Could not reach your account. Check your internet.'); }
  e.target.disabled = false; paintSync();
};
let askedSync = false;
async function syncKey() { // after signing in
  const who = session?.id; if (!who || kept('geolingo-sync') === 0) return;
  let k; try { k = await rpc('my_key'); } catch { return; } if (typeof k !== 'string') k = '';  // offline: whatever is here still works
  if (session?.id !== who) return;
  if (k) { if (k !== aiKey && (!aiKey || syncing())) { aiKey = k; try { localStorage.setItem(KEYNAME, k); } catch {} wakeOnline(); paint(); showPack(); } if (k === aiKey) keep('geolingo-sync', 1); }
  else if (syncing() && aiKey) { dropKey(); keep('geolingo-sync', null); } // removed on another device
  else if (aiKey && !askedSync && at === 'home' && !document.querySelector('dialog[open]')) { // a key from before this existed
    askedSync = true;
    const a = await choose('Use Smart mode on all your devices?', 'Your Google key would be saved to your account, encrypted, so you set it up only once.', [['Yes, save it', 'yes', 'main'], ['Only on this one', 'no']]);
    if (a === 'yes') { $('#syncKey').checked = true; await $('#syncKey').onchange({target: $('#syncKey')}); } else if (a === 'no') keep('geolingo-sync', 0);
  }
  paintSync();
}
function dropKey() { aiKey = ''; try { localStorage.removeItem(KEYNAME); } catch {} paint(); showPack(); }
async function keyFrom(raw) { const ok = await useKey(raw); $('#ksNote').textContent = ok ? '' : $('#keyNote').textContent; if (ok) { $('#ksKey').value = ''; $('#keyPop').close(); toast('Smart mode is on.'); } }
$('#ksPaste').onclick = async () => {
  let t = ''; try { t = NATIVE?.clipboard ? NATIVE.clipboard() : await navigator.clipboard.readText(); } catch { $('#ksHand').hidden = false; $('#ksKey').focus(); $('#ksNote').textContent = 'Press and hold in the box, then tap Paste.'; return; }
  $('#ksNote').textContent = 'Checking with Google…'; keyFrom(t);
};
$('#ksKey').oninput = e => { if (e.target.value.trim().length >= 30) keyFrom(e.target.value); };
let newPassword = false;
async function askNewPassword() {
  newPassword = false;
  const i = el('input', {type: 'password', autocomplete: 'new-password', minLength: 8, placeholder: 'New password, 8 or more characters'});
  const wait = choose('Choose a new password', '', [['Save', 'ok', 'main']]); $('#askText').append(i);
  await wait;
  const r = i.value.length < 8 ? {} : await fetch(SB + '/auth/v1/user', {method: 'PUT', headers: {apikey: SBKEY, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json'}, body: JSON.stringify({password: i.value})}).catch(() => ({}));
  toast(r.ok ? 'Password changed.' : 'The password was not changed. Use 8 or more characters.');
}
nlisten.link = m => cameBack(m.url).then(ok => ok && enter());

// ---- Screens ----
let at = '';
function paintBars() { // the phone's own bars match the page
  const c = at === 'auth' || $('#splash:not(.off)') ? '#142d2a' : getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  $('meta[name=theme-color]').content = c; NATIVE?.ground?.(c);
}
function show(name) {
  at = name; paintBars();
  document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== 's-' + name; });
  scrollTo(0, 0);
}
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => goHome(); });
function goHome() { stopNear(); reset(); paintHome(); show('home'); }
// The phone's back button: close what is open, else the page before, and on the first page ask before leaving
async function back() {
  const d = document.querySelector('dialog[open]'); if (d) return d.close('');
  if ($('#splash')) return;
  if (at === 'chat') return $('#chatBack').click();
  if (at === 'owner') return openYou(false);
  if (at === 'net' || at === 'near' || at === 'one' || (at === 'you' && profile)) return goHome();
  if (await choose('Exit GeoLingo?', '', [['Exit', 'yes', 'main'], ['Stay', '']]) === 'yes') NATIVE ? (NATIVE.exit ? NATIVE.exit() : NATIVE.leave()) : leavePage();
}
nlisten.back = back;
// In a browser or an installed web app, one spare history entry catches the back button
let leaving = false;
function guard() {
  if (!$('#ask').open) leaving = false;
  if (!NATIVE && !leaving && history.state !== 'in') history.pushState('in', ''); }
function leavePage() { leaving = true; history.go(history.state === 'in' ? -2 : -1); setTimeout(() => toast('Press back once more to leave.'), 700); } // some browsers only let the person's own press leave
addEventListener('pointerdown', guard); addEventListener('keydown', guard); // browsers only count entries added after a touch
addEventListener('popstate', () => { if (!NATIVE && !leaving) back(); });
const pretty = c => c ? c.slice(0, 4) + '-' + c.slice(4) : '';
const initial = n => [...(n || '?').trim()][0]?.toUpperCase() || '?';
function paintHome() {
  $('#meFace').textContent = initial(profile.name); $('#meName').textContent = 'Hi ' + profile.name;
  $('#meInfo').textContent = `${byCode(profile.lang).name}${profile.sex ? (profile.sex === 'm' ? ', man\'s voice' : ', woman\'s voice') : ''}. Tap to change.`;
  $('#meCode').textContent = pretty(profile.code) || 'Ready when online';
  $('#aName').textContent = profile.name; $('#aLang').textContent = byCode(profile.lang).own;
  paintPeople();
}
$('#copyId').onclick = async () => { try { await navigator.clipboard.writeText(pretty(profile.code)); toast('Account ID copied.'); } catch { toast('Your ID is ' + pretty(profile.code)); } };
function share(text) {
  if (NATIVE) return NATIVE.share(text);
  const copy = () => navigator.clipboard?.writeText(text).then(() => toast('Invitation copied. Paste it in any chat.'), () => toast(text));
  if (navigator.share) navigator.share({text}).catch(e => { if (e.name !== 'AbortError') copy(); }); else copy();
}
$('#shareId').onclick = () => share(`Talk with me on ${APP}. My account ID is ${pretty(profile.code)}. ${HOMEPAGE}`);
for (const b of document.querySelectorAll('.tell')) b.onclick = () => share(`I use ${APP} to talk with people who speak another language. You speak, it says it in theirs. It is free: ${HOMEPAGE}`);
$('#legal').hidden = $('#chatBy').hidden = !mlOn;
$('#openYou').onclick = () => { openYou(); };
function useProfile() { // the account holder's side always follows the profile
  S.A = profile.lang; S.va = profile.sex || 'auto';
  if (profile.sex && profile.pitch) hzOf[profile.sex] = profile.pitch;
  if (S.B === S.A) S.B = S.A === 'en-US' ? 'ar-AE' : 'en-US';
  save(); paint();
}
async function enter() { // after signing in, or on opening the app
  if (newPassword) await askNewPassword();
  try {
    const p = await db('profiles?select=code,name,lang,sex,pitch,voice&id=eq.' + session.id);
    if (!p.length) { profile = null; return openYou(true); }
    profile = p[0]; keep('omni-profile', profile);
  } catch (e) { if (!session) return; if (!profile) { show('auth'); $('#authNote').textContent = 'Could not load your profile. Check your internet.'; return; } } // offline: use what this phone remembers
  useProfile(); paintHome(); show('home'); startLive(); welcome();
}
$('#goOne').onclick = () => { unlock(); reset(); show('one'); firstTime('one'); };

// ---- Your profile, and reading your voice ----
const NUMBERS = '1   2   3   4   5   6   7   8   9   10';
const READ = {
  en: 'Good morning. Today is a beautiful day, and I am happy to talk with you.', hi: 'नमस्ते। आज का दिन बहुत सुंदर है, और आपसे बात करके मुझे खुशी हो रही है।', ur: 'السلام علیکم۔ آج کا دن بہت خوبصورت ہے، اور آپ سے بات کر کے مجھے خوشی ہو رہی ہے۔',
  ar: 'صباح الخير. اليوم يوم جميل، وأنا سعيد بالحديث معك.', bn: 'নমস্কার। আজ খুব সুন্দর একটি দিন, আপনার সঙ্গে কথা বলে আমার ভালো লাগছে।', ta: 'வணக்கம். இன்று மிகவும் அழகான நாள். உங்களுடன் பேசுவதில் எனக்கு மகிழ்ச்சி.',
  te: 'నమస్కారం. ఈ రోజు చాలా అందమైన రోజు. మీతో మాట్లాడటం నాకు సంతోషంగా ఉంది.', ml: 'നമസ്കാരം. ഇന്ന് വളരെ മനോഹരമായ ദിവസമാണ്. നിങ്ങളോട് സംസാരിക്കുന്നതിൽ എനിക്ക് സന്തോഷമുണ്ട്.', kn: 'ನಮಸ್ಕಾರ. ಇಂದು ತುಂಬಾ ಸುಂದರವಾದ ದಿನ. ನಿಮ್ಮೊಂದಿಗೆ ಮಾತನಾಡಲು ನನಗೆ ಸಂತೋಷವಾಗಿದೆ.',
  mr: 'नमस्कार. आजचा दिवस खूप सुंदर आहे, आणि तुमच्याशी बोलून मला आनंद होत आहे.', gu: 'નમસ્તે. આજનો દિવસ ખૂબ સુંદર છે, અને તમારી સાથે વાત કરીને મને આનંદ થાય છે.', fa: 'سلام. امروز روز زیبایی است و از صحبت با شما خوشحالم.', tr: 'Günaydın. Bugün çok güzel bir gün ve sizinle konuştuğum için mutluyum.',
  es: 'Buenos días. Hoy es un día precioso y me alegra hablar contigo.', fr: 'Bonjour. Il fait très beau aujourd’hui et c’est un plaisir de parler avec vous.', de: 'Guten Morgen. Heute ist ein schöner Tag, und ich freue mich, mit dir zu sprechen.', it: 'Buongiorno. Oggi è una bella giornata e mi fa piacere parlare con te.',
  pt: 'Bom dia. Hoje é um dia lindo e é um prazer falar com você.', ru: 'Доброе утро. Сегодня прекрасный день, и мне приятно с вами говорить.', zh: '早上好。今天天气很好，很高兴和你聊天。', ja: 'おはようございます。今日はとても良い天気で、お話しできてうれしいです。', ko: '안녕하세요. 오늘은 정말 좋은 날이고, 이야기를 나눌 수 있어서 기쁩니다.', id: 'Selamat pagi. Hari ini hari yang indah, dan saya senang berbicara dengan Anda.'
};
const CAST = {m: [['Algieba', 'Deep'], ['Charon', 'Calm'], ['Iapetus', 'Clear'], ['Puck', 'Bright']], f: [['Gacrux', 'Deep'], ['Sulafat', 'Warm'], ['Aoede', 'Light'], ['Leda', 'Bright']]};
let you = {}, reading = null;
$('#youLang').innerHTML = LANGS.map(l => `<option value="${l.code}">${l.own === l.name ? l.name : l.own + ' – ' + l.name}</option>`).join('');
function openYou(first) {
  you = profile ? {...profile} : {name: '', lang: LANGS.find(l => l.code === navigator.language)?.code || LANGS.find(l => base(l.code) === base(navigator.language || 'en'))?.code || 'en-US', sex: '', pitch: null, voice: ''};
  $('#youTitle').textContent = first ? 'About you' : 'Your profile'; $('#youBack').hidden = !!first; $('#deleteMe').hidden = !!first; $('#youMore').hidden = false; $('#voiceEdit').hidden = !!first; openVoice(!!first); $('#readNote').textContent = '';
  $('#youSave').textContent = first ? 'Save and continue' : 'Save'; $('#youNote').textContent = '';
  $('#youName').value = you.name; $('#youLang').value = you.lang; $('#readMic').innerHTML = MIC; paintYou(); show('you'); $('#ownerBtn').hidden = true; if (!first) checkOwner();
}
const openVoice = on => { $('#voiceBox').hidden = !on; $('#voiceEdit').setAttribute('aria-expanded', on); };
$('#voiceEdit').onclick = () => openVoice($('#voiceBox').hidden);
const unsaved = () => !profile || ['lang', 'sex', 'pitch', 'voice'].some(k => (you[k] || '') !== (profile[k] || '')) || $('#youName').value.trim() !== profile.name;
$('#youName').oninput = () => { $('#youSave').hidden = !unsaved(); };
function paintYou() {
  $('#youSave').hidden = !unsaved();
  $('#voiceNow').textContent = you.sex ? `${you.sex === 'm' ? 'Man' : 'Woman'}${(l => l ? ', ' + l[1].toLowerCase() : '')(CAST[you.sex].find(c => c[0] === you.voice))}` : 'Not set';
  $('#readMe').textContent = READ[base(you.lang)] || NUMBERS; $('#readMe').lang = you.lang;
  $('#voicePick').hidden = !you.sex;
  document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.sex === you.sex));
  const box = $('#voiceChips'); box.textContent = '';
  for (const [name, label] of CAST[you.sex] || []) box.append(el('button', {type: 'button', textContent: label, className: name === you.voice ? 'on' : '', onclick() {
    you.voice = name; paintYou();
    if (smart()) { hush(); unlock(); webSpeak($('#readMe').textContent, you.sex, name).catch(() => toast('Sample unavailable. Choice kept.')); }
    else toast('Saved. Set up Smart mode to hear it.');
  }}));
}
$('#youLang').onchange = e => { you.lang = e.target.value; paintYou(); };
document.querySelectorAll('.seg button').forEach(b => { b.onclick = () => { if (you.sex !== b.dataset.sex) { you.sex = b.dataset.sex; you.voice = nearVoice(you.sex, you.pitch || (you.sex === 'm' ? 118 : 205)); } paintYou(); }; });
$('#readMic').onclick = async () => {
  if (reading) { reading.stopNow = true; return; }
  hush(); unlock();
  const say = t => { $('#readNote').textContent = t; }, m = voiceMeter(); reading = {};
  const me = reading; $('#readMic').classList.add('on'); $('#readMic').innerHTML = STOP; say('Read it now…');
  try {
    await m.ready;
    for (let i = 0; i < 200 && !me.stopNow && m.found.length < 60; i++) { await new Promise(ok => setTimeout(ok, 100)); if (m.found.length > 4) say(`Hearing you: ${Math.min(99, Math.round(m.found.length / 60 * 100))}%`); }
    const n = m.found.length, g = m.stop();
    if (!g || n < 15) say('Too quiet. Move closer and try again.');
    else { you.pitch = Math.round(Math.min(500, Math.max(50, heardHz))); you.sex = g; you.voice = nearVoice(g, you.pitch); paintYou(); say(`Voice matched (${you.pitch} Hz). You can change it below.`); }
  } catch { m.stop(); say('The mic is blocked. Allow it for this app, then try again.'); }
  reading = null; $('#readMic').classList.remove('on'); $('#readMic').innerHTML = MIC;
};
$('#youBack').onclick = () => goHome();
$('#youSave').onclick = async () => {
  const say = t => { $('#youNote').textContent = t; }; you.name = $('#youName').value.trim();
  if (!you.name) return say('Add your name first.');
  if (!you.sex) return say('Read the sentence above first.');
  const row = {name: you.name, lang: you.lang, sex: you.sex, pitch: you.pitch || null, voice: you.voice || null};
  $('#youSave').disabled = true; say('Saving…');
  try {
    const p = profile ? await db('profiles?select=code,name,lang,sex,pitch,voice&id=eq.' + session.id, {method: 'PATCH', body: row, headers: {Prefer: 'return=representation'}})
      : await db('profiles?select=code,name,lang,sex,pitch,voice', {method: 'POST', body: {id: session.id, ...row}, headers: {Prefer: 'return=representation'}});
    const isNew = !profile; profile = p[0]; keep('omni-profile', profile); say(''); if (!isNew) toast('Saved.'); useProfile(); paintHome(); show('home'); startLive(); if (isNew) welcome();
  } catch { say('Could not save. Check your internet and try again.'); }
  finally { $('#youSave').disabled = false; }
};
$('#signOut').onclick = async () => {
  if (lockOn()) { const a = await choose('Sign out?', 'You can come back with your fingerprint, or remove this account from the phone.', [['Lock with fingerprint', 'lock', 'main'], ['Sign out fully', 'out'], ['Cancel', '']]); if (!a) return; if (a === 'lock') { leaveChat(); stopNear(); stopLive(); session = null; return lockScreen(); } }
  try { await authCall('logout?scope=local', {}, await token()); } catch {} signedOut(); };
$('#deleteMe').onclick = async () => {
  if (await choose('Delete your account?', 'Your profile, your people and your online conversations will be erased. This cannot be undone.', [['Delete everything', 'yes', 'danger'], ['Keep my account', '']]) !== 'yes') return;
  try { await rpc('delete_me'); signedOut('Your account is deleted.'); } catch { toast('Could not delete it. Check your internet.'); }
};

// ---- A conversation with another phone, online or nearby ----
let sharedB = S.keepB || null, unreadBy = new Map();
if (S.keepB) { [S.B, S.vb] = S.keepB; S.keepB = null; save(); }
const clean = (t, n = 2000) => String(t ?? '').slice(0, n);
function peerFrom(o) { return {name: clean(o.name, 40) || 'Someone', lang: LANGS.some(l => l.code === o.lang) ? o.lang : 'en-US', sex: o.sex === 'm' || o.sex === 'f' ? o.sex : '', pitch: +o.pitch > 49 && +o.pitch < 501 ? +o.pitch : 0, voice: /^[A-Za-z]{2,30}$/.test(o.voice || '') ? o.voice : ''}; }
function enterChat(peer) { // peer: peerFrom() plus kind, send(body) and close()
  S.keepB = [S.B, S.vb]; remote = null; reset(); remote = peer; S.B = peer.lang; save(); paint(); reset();
  $('#talk').textContent = ''; $('#dock').append(side.A.el); document.querySelector('#s-chat .packslot').append($('#pack'));
  $('#peerName').textContent = peer.name; $('#peerInfo').textContent = `${byCode(peer.lang).name}, ${peer.kind === 'near' ? 'nearby' : 'online'}`;
  show('chat');
}
function leaveChat() {
  if (!remote) return; const was = remote; remote = null; reset();
  $('#main').append(side.A.el); document.querySelector('#s-one .packslot').append($('#pack'));
  if (S.keepB) { [S.B, S.vb] = S.keepB; S.keepB = null; save(); paint(); }
  was.close?.();
}
$('#chatBack').onclick = async () => {
  const k = remote?.kind;
  if (k === 'near' && await choose('End this conversation?', 'The two phones will disconnect.', [['End it', 'yes', 'main'], ['Stay', '']]) !== 'yes') return;
  leaveChat(); if (k === 'net') { paintPeople(); show('net'); } else goHome();
};
let aloud = true;
$('#aloud').onclick = e => { aloud = !aloud; e.target.setAttribute('aria-pressed', aloud); if (!aloud) hush(); };
function bubble(mine, big, small, again) {
  const box = $('#talk'), li = el('li', {className: mine ? 'mine' : ''}, el('p', {dir: 'auto', textContent: big}), small && small !== big ? el('small', {dir: 'auto', textContent: small}) : null);
  if (again) li.append(el('button', {textContent: 'Play', onclick: again}));
  box.append(li); while (box.children.length > 200) box.firstChild.remove();
  box.scrollTop = box.scrollHeight; return li;
}
const sysLine = t => { $('#talk').append(el('li', {className: 'sys', textContent: t})); $('#talk').scrollTop = 1e9; };
async function sendTurn(text, out) { // called by app.js when something has been said and translated
  const s = side.A, to = remote, body = {s: clean(text), d: clean(out), f: S.A, t: to.lang, g: profile.sex || voiceOf(s), p: profile.pitch || 0, v: profile.voice || ''};
  s.text.value = ''; s.go.hidden = s.ask.hidden = s.play.hidden = true; note(s, 'Sending…');
  try { await to.send(body); if (remote === to) { bubble(true, body.s, body.d); note(s); } }
  catch { if (remote === to) { s.text.value = text; s.go.hidden = false; note(s, 'Not sent. Tap Translate to try again.'); } }
}
async function heardFrom(body, old) { // something the other person said
  const from = remote; if (!from) return;
  const s = clean(body.s), f = LANGS.some(l => l.code === body.f) ? body.f : from.lang; let d = body.t === S.A ? clean(body.d) : '';
  if (!s) return;
  const g = body.g === 'm' || body.g === 'f' ? body.g : from.sex;
  const say = () => { if (+body.p > 49 && +body.p < 501 && g) hzOf[g] = +body.p; castVoice = /^[A-Za-z]{2,30}$/.test(body.v || '') ? body.v : ''; return speak(side.A, d || s, S.A, g); };
  const li = bubble(false, d || s, d ? s : '', () => { unlock(); say(); });
  if (!d && f !== S.A) { // their phone could not translate it: do it here
    li.lastChild.disabled = true;
    try { d = await fetchTranslation(s, f, S.A, AbortSignal.timeout ? AbortSignal.timeout(20000) : new AbortController().signal); li.firstChild.textContent = d; li.insertBefore(el('small', {dir: 'auto', textContent: s}), li.lastChild); }
    catch { li.insertBefore(el('small', {textContent: 'Not translated. Get this language in Settings for use without internet.'}), li.lastChild); }
    li.lastChild.disabled = false;
  }
  if (!old && aloud && remote === from && !live && !document.hidden) say();
}

// ---- Online: people and messages ----
let links = [], sock = null, beat = null, sockOk = false, pollT = null, chatLink = '', lastId = 0;
function startLive() { stopLive(); loadLinks(); openSocket(); const tick = () => { pollT = setTimeout(() => { if (!document.hidden) { pull(); if (at === 'net' || at === 'home') loadLinks(); } tick(); }, sockOk ? 25000 : 5000); }; tick(); }
function stopLive() { clearTimeout(pollT); clearInterval(beat); if (sock) { const s = sock; sock = null; s.onclose = null; s.close(); } sockOk = false; }
async function openSocket() {
  if (!session || !navigator.onLine) return;
  let t; try { t = await token(); } catch { return; }
  clearInterval(beat); if (sock) { sock.onclose = null; sock.close(); }
  const w = sock = new WebSocket(SB.replace('https', 'wss') + '/realtime/v1/websocket?vsn=1.0.0&apikey=' + SBKEY), topic = 'realtime:omni';
  const send = o => { if (w.readyState === 1) w.send(JSON.stringify(o)); };
  w.onopen = () => {
    send({topic, event: 'phx_join', ref: '1', join_ref: '1', payload: {access_token: t, config: {broadcast: {self: false}, presence: {key: ''}, postgres_changes: [{event: 'INSERT', schema: 'public', table: 'messages'}, {event: '*', schema: 'public', table: 'links'}]}}});
    beat = setInterval(async () => { send({topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'h'}); try { const n = await token(); if (n !== t) { t = n; send({topic, event: 'access_token', payload: {access_token: n}, ref: 't'}); } } catch {} }, 25000);
  };
  w.onmessage = ({data}) => {
    let m; try { m = JSON.parse(data); } catch { return; }
    if (m.event === 'phx_reply' && m.ref === '1') sockOk = m.payload?.status === 'ok';
    if (m.event !== 'postgres_changes') return;
    const x = m.payload?.data; if (x?.table === 'links') return loadLinks();
    if (x?.table === 'messages') { const l = x.record?.link_id; if (l === chatLink) return pull(); const who = links.find(k => k.id === l); if (who) { unreadBy.set(l, (unreadBy.get(l) || 0) + 1); paintPeople(); toast(`${who.name} sent you a message.`); } }
  };
  w.onclose = () => { sockOk = false; clearInterval(beat); if (sock === w) { sock = null; setTimeout(() => { if (!sock && session && profile) openSocket(); }, 6000); } };
}
addEventListener('online', () => { if (session && profile) { openSocket(); loadLinks(); } else if (session) enter(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && session && profile) { pull(); loadLinks(); if (!sock) openSocket(); } });
async function loadLinks() { if (!profile) return; try { links = await rpc('my_links'); paintPeople(); if (remote?.kind === 'net' && !links.some(l => l.id === chatLink && l.status === 'open')) { leaveChat(); show('net'); toast('This conversation has ended.'); } } catch {} }
function person(l, short) {
  const p = peerFrom(l), n = unreadBy.get(l.id);
  const li = el('li', {className: n || (l.status === 'asked' && !l.mine) ? 'new' : ''}, el('span', {className: 'ava', textContent: initial(p.name)}),
    el('span', {}, el('b', {textContent: p.name}), el('small', {textContent: l.status === 'asked' ? (l.mine ? 'Waiting for them to accept' : 'Wants to connect with you') : l.status === 'blocked' ? 'Blocked' : n ? `${n} new` : byCode(p.lang).name})));
  const act = (label, answer, cls) => el('button', {textContent: label, className: cls || '', async onclick(e) { e.target.disabled = true; try { await rpc('answer_link', {link: l.id, answer}); } catch { toast('That did not work. Check your internet.'); } loadLinks(); }});
  if (l.status === 'open') { li.append(el('button', {textContent: 'Talk', className: 'yes', onclick: () => talkTo(l)})); if (!short) li.append(el('button', {textContent: 'More', onclick: () => more(l)})); }
  else if (l.status === 'blocked') li.append(act('Unblock', 'remove'));
  else if (l.mine) li.append(act('Cancel', 'remove'));
  else li.append(act('Accept', 'yes', 'yes'), act('No', 'no'), act('Block', 'block'));
  return li;
}
async function more(l) {
  const a = await choose(l.name, '', [['Remove', 'remove'], ['Block', 'block', 'danger'], ['Close', '']]); if (!a) return;
  if (await choose(a === 'block' ? `Block ${l.name}?` : `Remove ${l.name}?`, 'Your conversation with them will be erased for both of you.', [[a === 'block' ? 'Block' : 'Remove', 'yes', 'danger'], ['Cancel', '']]) !== 'yes') return;
  try { await rpc('answer_link', {link: l.id, answer: a}); } catch { toast('That did not work. Check your internet.'); } loadLinks();
}
function paintPeople() {
  const open = links.filter(l => l.status === 'open'), ask = links.filter(l => l.status === 'asked' && !l.mine);
  $('#people').replaceChildren(...[...ask, ...open, ...links.filter(l => !ask.includes(l) && !open.includes(l))].map(l => person(l)));
  $('#recent').replaceChildren(...open.slice(0, 4).map(l => person(l, true))); $('#recentTitle').hidden = !open.length;
  const n = ask.length + [...unreadBy.values()].reduce((a, b) => a + b, 0); $('#netDot').hidden = !n; $('#netDot').textContent = n;
}
$('#goNet').onclick = () => { unlock(); show('net'); $('#findNote').textContent = navigator.onLine ? '' : 'You are offline. Online conversations need internet.'; loadLinks(); firstTime('net'); };
$('#findForm').onsubmit = async e => {
  e.preventDefault(); const say = t => { $('#findNote').textContent = t; }, code = $('#findCode').value.replace(/[^a-z0-9]/gi, '');
  if (code.length !== 8) return say('An account ID has 8 letters and numbers.');
  say('Looking…');
  try { const r = await rpc('connect_to', {code}); $('#findCode').value = ''; say(r === 'open' ? 'You are connected.' : 'Request sent. You can talk once they accept.'); loadLinks(); }
  catch (x) { say({'not found': 'No account has this ID. Check it with them.', self: 'That is your own ID.', 'too many': 'You have sent many requests today. Try again tomorrow.'}[x.message] || 'That did not work. Check your internet.'); }
};
async function talkTo(l) {
  unlock(); unreadBy.delete(l.id); chatLink = l.id; lastId = 0; pulling = true; // no live messages until the earlier ones are on screen
  enterChat({...peerFrom(l), kind: 'net', send: body => db('messages', {method: 'POST', body: {link_id: l.id, body}, headers: {Prefer: 'return=representation'}}).then(r => { seenIds.add(r[0].id); }), close() { chatLink = ''; }});
  try {
    const m = await db(`messages?link_id=eq.${l.id}&order=id.desc&limit=40`); if (chatLink !== l.id) return;
    for (const x of m.reverse()) { lastId = x.id; seenIds.add(x.id); x.sender === session.id ? bubble(true, clean(x.body.s), clean(x.body.d)) : await heardFrom(x.body, true); }
    if (!m.length) sysLine(`Speak ${byCode(S.A).name}. ${remote.name} hears ${byCode(remote.lang).name}.`);
  } catch { sysLine('Earlier messages could not load.'); }
  pulling = false; if (again) pull();
}
const seenIds = new Set(); let pulling = false, again = false;
async function pull() {
  if (!chatLink) return; if (pulling) { again = true; return; } pulling = true; const l = chatLink;
  try { do { again = false; for (const x of await db(`messages?link_id=eq.${l}&id=gt.${lastId}&order=id.asc&limit=50`)) { if (chatLink !== l) break; lastId = Math.max(lastId, x.id); if (seenIds.has(x.id)) continue; seenIds.add(x.id); if (x.sender !== session.id) await heardFrom(x.body); } } while (again && chatLink === l); } catch {}
  pulling = false;
}

// ---- Nearby: the Android app connects two phones without internet ----
let nearOn = false, nearPeer = null;
$('#goNear').onclick = () => {
  unlock(); show('near'); $('#nearList').textContent = ''; $('#getApp').hidden = !!NATIVE;
  if (!NATIVE) { $('#nearNote').textContent = /Android/i.test(navigator.userAgent) ? 'This needs the Android app on both phones.' : 'This needs two Android phones with the app.'; return; }
  nearOn = true; $('#nearNote').textContent = 'Looking… Open Talk nearby on the other phone too.';
  NATIVE.nearStart(JSON.stringify([profile.name.slice(0, 24), profile.lang]));
  firstTime('near');
};
function stopNear() { if (nearOn || nearPeer) { nearOn = false; nearPeer = null; NATIVE?.nearStop(); } }
const nearName = t => { try { const [n, l] = JSON.parse(t); return {name: clean(n, 24) || 'A phone', lang: LANGS.some(x => x.code === l) ? l : ''}; } catch { return {name: 'A phone', lang: ''}; } };
nlisten.near = async m => {
  const row = id => $('#nearList').querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (m.e === 'found' && nearOn && !row(m.ep)) {
    const p = nearName(m.name), li = el('li', {}, el('span', {className: 'ava', textContent: initial(p.name)}), el('span', {}, el('b', {textContent: p.name}), el('small', {textContent: p.lang ? byCode(p.lang).name : ''})), el('button', {className: 'yes', textContent: 'Connect', onclick(e) { e.target.disabled = true; e.target.textContent = 'Connecting…'; NATIVE.nearConnect(m.ep); }}));
    li.dataset.id = m.ep; $('#nearList').append(li);
  } else if (m.e === 'lost') row(m.ep)?.remove();
  else if (m.e === 'ask') {
    const p = nearName(m.name), ok = await choose(`Connect with ${p.name}?`, `Both phones should show this code:\n${clean(m.code, 8)}`, [['The codes match', 'yes', 'main'], ['Cancel', '']]);
    NATIVE.nearAnswer(m.ep, ok === 'yes');
  } else if (m.e === 'open') { nearPeer = {ep: m.ep, ...nearName(m.name)}; NATIVE.nearSend(JSON.stringify({hi: 1, name: profile.name, lang: profile.lang, sex: profile.sex, pitch: profile.pitch, voice: profile.voice})); $('#nearNote').textContent = 'Connected. Starting…'; }
  else if (m.e === 'data' && nearPeer) {
    let b; try { b = JSON.parse(m.data); } catch { return; }
    if (b.hi && !remote) enterChat({...peerFrom(b), kind: 'near', async send(body) { if (!nearPeer || !NATIVE.nearSend(JSON.stringify(body))) throw Error('not connected'); }, close: stopNear}), sysLine(`Connected. Speak ${byCode(S.A).name}. ${remote.name} hears ${byCode(remote.lang).name}.`);
    else if (!b.hi && remote?.kind === 'near') heardFrom(b);
  } else if (m.e === 'closed' || m.e === 'refused') {
    nearPeer = null; const b = row(m.ep)?.querySelector('button'); if (b) { b.disabled = false; b.textContent = 'Connect'; }
    if ($('#ask').open) $('#ask').close();
    if (remote?.kind === 'near') { const n = remote.name; leaveChat(); goHome(); toast(`${n}'s phone disconnected.`); } else if (m.e === 'refused') toast('The phones did not connect. Try again.');
  } else if (m.e === 'error') $('#nearNote').textContent = m.error === 'permission' ? 'Allow Nearby devices for this app in the phone settings, then come back.' : m.error === 'bluetooth' ? 'Turn on Bluetooth, and Location on older phones, then try again.' : 'Nearby could not start on this phone. Check that Bluetooth is on.';
};

// ---- Start ----
for (const b of document.querySelectorAll('.mic')) if (!b.innerHTML) b.innerHTML = MIC;
authMode(!kept('geolingo-known') && !profile); bootEngine();
// The splash stays long enough to be seen, and never holds up what loads behind it
const splashed = new Promise(ok => setTimeout(() => { const s = $('#splash'); s?.classList.add('off'); paintBars(); setTimeout(() => s?.remove(), 400); ok(); }, Math.max(0, 2500 - performance.now())));
splashed.then(() => { if (at === 'home') welcome(); });
(async () => {
  if (await cameBack(location.href)) return enter();
  if (lockOn()) { lockScreen(); await splashed; return unlockApp(); }
  if (!session) return show('auth');
  if (profile) { useProfile(); paintHome(); show('home'); } // open at once, then refresh from the account
  enterQuietly();
})();
async function enterQuietly() {
  if (!profile) return enter();
  try { const p = await db('profiles?select=code,name,lang,sex,pitch,voice&id=eq.' + session.id); if (p[0]) { profile = p[0]; keep('omni-profile', profile); if (at === 'home') { useProfile(); paintHome(); } } } catch {}
  if (session) { startLive(); if (at === 'home') welcome(); }
}

// ---- Light and dark ----
function look(l) {
  const dark = l === 'dark' || (l === 'auto' && (NATIVE?.night ? NATIVE.night() : matchMedia('(prefers-color-scheme:dark)').matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  paintBars();
  for (const b of $('#themes').children) b.setAttribute('aria-pressed', b.dataset.look === l);
}
const lookNow = () => { try { return localStorage.getItem('geolingo-look') || 'light'; } catch { return 'light'; } };
for (const b of $('#themes').children) b.onclick = () => { try { localStorage.setItem('geolingo-look', b.dataset.look); } catch {} look(b.dataset.look); };
look(lookNow());
document.addEventListener('visibilitychange', () => { if (!document.hidden && lookNow() === 'auto') look('auto'); });

// ---- How each way of talking works: shown once the first time, and behind the ? after that ----
const HOW = {
  one: ['Share this phone', 'Two people, one phone.', ['Choose their language.', 'Tap your mic and speak.', 'Their mic opens next, so they can reply.'], 'Tap Flip if they sit opposite you.'],
  net: ['Talk online', 'Two people, anywhere.', ['Enter their account ID and tap Ask.', 'They accept, just once.', 'Tap Talk, then the mic.'], 'Both need an account and internet. Messages are kept for 30 days.'],
  near: ['Talk nearby', 'Two phones, no internet.', ['Open Talk nearby on both phones.', 'Tap their name and compare codes.', 'Tap the mic and speak.'], 'Both need the Android app and Bluetooth on. Sign in and download both languages before you go offline.']
};
function howTo(k) {
  const [t, who, steps, tip] = HOW[k] || ['Which one?'];
  $('#howTitle').textContent = t;
  const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  const box = $('#howBody'); box.textContent = '';
  if (steps) { const ol = document.createElement('ol'); steps.forEach(x => ol.append(el('li', x))); box.append(el('p', who, 'who2'), ol, el('p', tip, 'tip')); }
  else for (const [q, a] of [['Face to face, one phone', 'Share this phone'], ['In different places', 'Talk online'], ['Close by, no internet', 'Talk nearby']]) { const p = document.createElement('p'); p.className = 'pair'; p.append(el('span', q), el('b', a)); box.append(p); }
  $('#guide').showModal();
}
function firstTime(k) { let seen = ''; try { seen = localStorage.getItem('geolingo-seen') || ''; if (!seen.includes(k + ';')) localStorage.setItem('geolingo-seen', seen + k + ';'); } catch { return; } if (!seen.includes(k + ';')) howTo(k); }
$('#howOk').onclick = () => $('#guide').close();
$('#help').onclick = () => howTo();
for (const b of document.querySelectorAll('[data-how]')) b.onclick = () => howTo(b.dataset.how);

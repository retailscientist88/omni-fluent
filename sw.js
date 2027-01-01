'use strict';
// Keeps the app itself on the phone so it opens without internet. Language packs and voices are stored separately.
const SHELL = 'omni-shell-27';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'style.css', 'hello.svg', 'bubbles-top.svg', 'bubbles-low.svg', 'bubbles-ring.svg', 'icon.svg', 'manrope.woff', 'inter.woff', 'app.js', 'ui.js', 'engine/worker.js', 'engine/voice.js', 'engine/voice-lite.js', 'engine/bergamot-translator-worker.js', 'engine/bergamot-translator-worker.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('omni-shell') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// These two headers let the voice engine use several processor cores
const isolate = r => {
  if (!r || r.type === 'opaque' || r.type === 'error' || r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(r.body, {status: r.status, statusText: r.statusText, headers: h});
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === 'https://cdn.jsdelivr.net') // fixed versions, so a stored copy is always right
    return e.respondWith(caches.match(e.request.url).then(hit => hit || fetch(e.request.url, {mode: 'cors', credentials: 'omit'}).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open('omni-voice-1').then(c => c.put(e.request.url, copy)); }
      return r;
    })));
  if (u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); }
    return isolate(r);
  }).catch(async () => isolate((await caches.match(e.request, {ignoreSearch: true})) || (e.request.mode === 'navigate' ? await caches.match('./') : Response.error()))));
});

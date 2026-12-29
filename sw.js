/* ورّاق — service worker: app shell offline-first */
const VERSION = 'warraq-v4';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Refresh the app shell on arrival while leaving the existing offline OCR assets cached.
async function appNavigation(req) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(req, { cache: 'no-cache', signal: controller.signal });
    if (res.ok) {
      try {
        const cache = await caches.open(VERSION);
        await Promise.all(SHELL.slice(0, 2).map(path => cache.put(path, res.clone())));
      } catch (_) { }
      return res;
    }
    const cached = await caches.match(req, { ignoreSearch: true }) || await caches.match('./index.html');
    return cached || res;
  } catch (_) {
    return await caches.match(req, { ignoreSearch: true }) || await caches.match('./index.html') || Response.error();
  } finally { clearTimeout(timer); }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate' && SHELL.slice(0, 2).some(path =>
    url.pathname === new URL(path, self.registration.scope).pathname)) {
    e.respondWith(appNavigation(req));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy)).catch(() => { });
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});


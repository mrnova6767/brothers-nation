/* Brothers Nation service worker: makes the app installable and usable offline with the last news. */
const SHELL = 'bn-shell-v1';
const IMAGES = 'bn-images-v1';
const MAX_IMAGES = 150;
const SHELL_FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== IMAGES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k); // oldest first
}

// news.json: always try the internet first; fall back to the last saved copy when offline.
async function newsFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: 'no-store' });
    if (res.ok) cache.put('news.json', res.clone());
    return res;
  } catch {
    return (await cache.match('news.json')) || Response.error();
  }
}

// App files and fonts: answer instantly from the saved copy, and refresh that copy in the background.
async function staleWhileRevalidate(req, e) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  const refresh = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; });
  if (hit) { e.waitUntil(refresh.catch(() => {})); return hit; }
  try { return await refresh; }
  catch { return (req.mode === 'navigate' && await cache.match('index.html')) || Response.error(); }
}

// Story photos and outlet logos: keep the most recent 150 so they show up offline too.
async function imageCache(req, e) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    e.waitUntil(cache.put(req, res.clone()).then(() => trim(IMAGES, MAX_IMAGES)).catch(() => {}));
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.endsWith('/news.json')) e.respondWith(newsFirst(req));
    else e.respondWith(staleWhileRevalidate(req, e));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(staleWhileRevalidate(req, e));
  } else if (req.destination === 'image') {
    e.respondWith(imageCache(req, e));
  }
});

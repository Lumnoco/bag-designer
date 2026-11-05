// Seam Allowance service worker (KEV-398): keeps the app shell so it opens with no connection.
// Registered by js/pwa.js on http(s) only; file:// never sees it.
//
// Network-first: online, every request goes to the network (revalidating the HTTP cache) and the
// fresh copy replaces the cached one, so a new deploy reaches users on their next load whether or
// not VERSION changed. Offline, or when the network takes longer than TIMEOUT_MS, the cached copy
// is served. VERSION names the cache; `node tools/sw-version.js` stamps it with a hash of the shell
// so each deploy installs a fresh worker, which re-fetches everything and drops the old cache.
// Only this origin's GETs are handled. Designs live in localStorage, which this never touches.
const VERSION = 'f756c280cb';
const CACHE = 'seam-allowance-' + VERSION;
const TIMEOUT_MS = 4000;
// The page's own stylesheet and scripts are read from index.html at install, so this list never
// needs to follow index.html; these are the files it doesn't name directly.
const EXTRA = ['manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => e.waitUntil(precache().then(() => self.skipWaiting())));

async function precache() {
  const cache = await caches.open(CACHE);
  const page = await fetch('./', { cache: 'reload' });
  if (!page.ok) throw new Error('index.html: ' + page.status);
  const html = await page.clone().text();
  // Relative src/href values only (no "#…", "http:", "data:").
  const refs = [...html.matchAll(/\b(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]);
  await cache.put('./', page);
  await Promise.all([...new Set(refs.concat(EXTRA))].map((u) =>
    fetch(u, { cache: 'reload' }).then((r) => r.ok && cache.put(u, r)).catch(() => {})));
}

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('seam-allowance-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(networkFirst(e));
});

async function networkFirst(e) {
  const req = e.request;
  const cache = await caches.open(CACHE);
  // Every page load is index.html (routes live in the #hash), cached once under './'.
  const key = req.mode === 'navigate' ? './' : req;
  const net = fetch(req, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) await cache.put(key, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (r && !done) { done = true; resolve(r); } return r; };
    const fromCache = () => cache.match(key).then(finish);
    const timer = setTimeout(fromCache, TIMEOUT_MS);
    net.then((res) => { clearTimeout(timer); finish(res); },
      () => { clearTimeout(timer); fromCache().then((r) => r || finish(Response.error())); });
  });
}

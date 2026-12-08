// OneForAll service worker (generated at build time from build/sw-template.js).
const VERSION = '__VERSION__';
const BASE = '__BASE__';
const PRECACHE = __PRECACHE__;
const SHELL = `ofa-shell-${VERSION}`;
const RUNTIME = 'ofa-runtime-v1'; // hashed, immutable files: kept across versions

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('ofa-shell-') && k !== SHELL).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isImmutable = (url) => url.pathname.startsWith(`${BASE}assets/`) || url.pathname.startsWith(`${BASE}models/`);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;

  // Pages: network first (fresh deploys), fall back to the cached app shell offline.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        return res;
      } catch {
        const shell = await caches.open(SHELL);
        return (await shell.match(req, { ignoreSearch: true })) || (await shell.match(`${BASE}index.html`)) || Response.error();
      }
    })());
    return;
  }

  // Hashed build assets & models: cache first, store on first use.
  if (isImmutable(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(RUNTIME);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }

  // Everything else (manifest, icons...): stale-while-revalidate from the shell cache.
  event.respondWith((async () => {
    const cache = await caches.open(SHELL);
    const hit = await cache.match(req);
    const net = fetch(req).then((res) => { if (res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {}); return res; }).catch(() => null);
    return hit || (await net) || Response.error();
  })());
});

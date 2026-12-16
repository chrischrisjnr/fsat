// Service worker: offline-first app shell, plus whole-tour precache on demand.
//
// - On install we cache the app shell (HTML, JS, CSS, icons).
// - The "Save tour for offline use" button (main.js) adds all audio + photos
//   to the same versioned cache.
// - Requests are served cache-first for media (immutable, large) and
//   network-first for navigations (so content updates arrive when online).
// - Map tiles are cached opportunistically as you browse the map.

const MANIFEST_URL = '/precache-manifest.json';
const TILE_CACHE = 'fsaw-tiles';
const TILE_LIMIT = 400;

async function readManifest() {
  const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
  return res.json();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const { version, files } = await readManifest();
      const cache = await caches.open(`fsaw-${version}`);
      const shell = files.filter((f) => !/\/(audio|img)\//.test(f));
      await cache.addAll(shell);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const { version } = await readManifest().catch(() => ({ version: null }));
      const keep = new Set([`fsaw-${version}`, TILE_CACHE]);
      const names = await caches.keys();
      // Carry downloaded media over from older versions before deleting them,
      // so an app update doesn't wipe a walker's offline tour.
      const current = version && (await caches.open(`fsaw-${version}`));
      for (const name of names.filter((n) => n.startsWith('fsaw-') && !keep.has(n))) {
        if (current) {
          const old = await caches.open(name);
          for (const req of await old.keys()) {
            if (/\/(audio|img)\//.test(req.url) && !(await current.match(req))) {
              const res = await old.match(req);
              if (res) await current.put(req, res);
            }
          }
        }
        await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function trimTiles(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - TILE_LIMIT))) await cache.delete(key);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // OpenStreetMap tiles: stale-while-revalidate, size-limited.
  if (url.hostname === 'tile.openstreetmap.org') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(TILE_CACHE);
        const hit = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone()).then(() => trimTiles(cache));
            return res;
          })
          .catch(() => hit);
        return hit ?? network;
      })(),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Page navigations: network-first, fall back to the cached shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match('/')) ?? Response.error()),
    );
    return;
  }

  // Audio needs Range support for seeking: serve from cache when we have it,
  // slicing the cached body ourselves if a byte range was requested.
  if (url.pathname.startsWith('/audio/')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(url.pathname);
        if (!cached) return fetch(request);
        const range = request.headers.get('range');
        if (!range) return cached;
        const buf = await cached.arrayBuffer();
        const [, startStr, endStr] = /bytes=(\d*)-(\d*)/.exec(range) ?? [];
        const start = Number(startStr || 0);
        const end = endStr ? Number(endStr) : buf.byteLength - 1;
        return new Response(buf.slice(start, end + 1), {
          status: 206,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
            'Content-Length': String(end - start + 1),
            'Accept-Ranges': 'bytes',
          },
        });
      })(),
    );
    return;
  }

  // Everything else (hashed assets, photos, icons): cache-first.
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      return fetch(request);
    })(),
  );
});

// Cache only content-versioned runtime files in this Pages project. The HTML
// stays on the network so a release can change the keys.
const scope = self.registration.scope;
const cacheName = 'aquarium-assets:' + scope;
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

function versioned(request) {
  return request.method === 'GET' && request.url.startsWith(scope)
    && /\.(js|css|webp|glb|json)\?v=[0-9a-f]{16}$/.test(request.url) && !request.headers.has('Range');
}

async function cached(request, warm = false) {
  let store;
  // One slot per path. Replacing a file leaves other assets untouched.
  const key = request.url.split('?')[0];
  try {
    store = await caches.open(cacheName);
    const hit = await store.match(key);
    if (hit?.url === request.url) return { response: hit };
  } catch {
    // Storage disabled, full, or evicted.
  }
  // The initial page may have loaded scripts before this worker took control.
  // Copy those from the HTTP cache only, never download them a second time.
  if (warm && !store) return {};
  const response = await fetch(request, warm ? { cache: 'only-if-cached', mode: 'same-origin' } : {});
  if (store && response.status === 200 && response.url === request.url) {
    return { response, write: store.put(key, warm ? response : response.clone()).catch(() => {}) };
  }
  return { response };
}

self.addEventListener('fetch', event => {
  if (!versioned(event.request)) return;
  const result = cached(event.request);
  event.respondWith(result.then(item => item.response));
  event.waitUntil(result.then(item => item.write));
});

self.addEventListener('message', event => {
  if (!event.source?.url.startsWith(scope) || !Array.isArray(event.data?.warm)) return;
  event.waitUntil(Promise.allSettled(event.data.warm.map(async url => {
    const request = new Request(url);
    if (versioned(request)) await (await cached(request, true)).write;
  })));
});

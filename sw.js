// Service worker: keeps a copy of the app so it reopens offline.
// The app's own files: newest from the network, the saved copy when offline.
// OpenCV.js is 10 MB and never changes for a version, so the saved copy is used first.
const APP = 'app-v1';
const OPENCV = 'opencv-4.10.0';
const OPENCV_URL = 'vendor/opencv.js';
const FILES = ['./', 'index.html', 'how.html', 'style.css', 'js/app.js', 'js/pipeline.js',
  'js/coins.js', 'js/estimate.js', 'js/history.js', 'js/evaluate.js', 'js/offline.js',
  'tests/labels.json'];

async function keep(cacheName, request, response) {
  if (!response.ok) throw new Error(`${response.status} for ${response.url}`);
  // A page cannot be answered with a redirected response, so rebuild it.
  const copy = response.redirected
    ? new Response(await response.blob(), { status: response.status, headers: response.headers })
    : response;
  const cache = await caches.open(cacheName);
  await cache.put(request, copy);
}

const add = async (cacheName, url) => keep(cacheName, url, await fetch(url, { cache: 'no-cache' }));

async function install() {
  await Promise.all(FILES.map((url) => add(APP, url)));
  if (!(await caches.match(OPENCV_URL))) await add(OPENCV, OPENCV_URL);
  // Test photos for the "How it works" page. A missing one must not stop the install.
  const labels = await (await caches.match('tests/labels.json')).json();
  await Promise.allSettled(labels.map((l) => add(APP, `tests/${l.file}`)));
  await self.skipWaiting();
}

self.addEventListener('install', (event) => event.waitUntil(install()));

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const old = (await caches.keys()).filter((name) => name !== APP && name !== OPENCV);
  await Promise.all(old.map((name) => caches.delete(name)));
  await self.clients.claim();
})()));

async function answer(request) {
  if (request.url.endsWith(OPENCV_URL)) {
    const saved = await caches.match(request);
    if (saved) return saved;
  }
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok && !response.redirected) {
      const name = request.url.endsWith(OPENCV_URL) ? OPENCV : APP;
      keep(name, request, response.clone()).catch(console.error);
    }
    return response;
  } catch (error) {
    const saved = await caches.match(request, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(answer(event.request));
});

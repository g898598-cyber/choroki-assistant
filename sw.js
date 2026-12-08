/* 초록이 CHOROKI — Service Worker
   네트워크 우선, 오프라인이면 마지막으로 받은 화면을 보여 줍니다.
   새 버전은 캐시 이름을 올리면 자동 교체됩니다. */
const CACHE = 'choroki-v3.4.6';
const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './css/shell.css?v=345',
  './js/data.js',
  './js/store.js',
  './js/speech.js',
  './js/nlu.js?v=344',
  './js/ai.js?v=345',
  './js/google.js?v=346',
  './js/requests.js?v=345',
  './js/shorts.js?v=332',
  './js/profile.js',
  './js/character.js',
  './js/ui.js?v=346',
  './js/credits.js?v=344',
  './js/images.js?v=345',
  './js/operations.js',
  './js/morning.js?v=340',
  './manifest.json',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('choroki-') && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Gemini 등 외부 API는 캐시하지 않음

  event.respondWith(
    fetch(req).then((res) => {
      if (!res.ok) return res;
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() =>
      caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
    )
  );
});

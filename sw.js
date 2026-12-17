// Guarda o app no aparelho pra abrir sem internet (sinal de bar é sempre ruim).
// Ao mudar qualquer arquivo do app, suba a versão abaixo.
const CACHE = 'cerva-v3';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];
// Com rede ruim, espera no máximo isso antes de usar a cópia guardada.
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // 'reload' ignora o cache HTTP do navegador, senão pode guardar a versão velha
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Rede primeiro (pega a versão nova na hora); sem rede ou rede lenta, usa a cópia guardada.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // navegação não aceita RequestInit, então refaz o pedido pela URL
    const fresh = request.mode === 'navigate'
      ? new Request(request.url, { cache: 'no-cache' })
      : new Request(request, { cache: 'no-cache' });
    const network = fetch(fresh).then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    });
    event.waitUntil(network.catch(() => {}));
    const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
    try {
      const res = await Promise.race([network, timeout]);
      if (res) return res;
    } catch (_) {
      // sem rede: cai pra cópia guardada
    }
    const cached = (await cache.match(request, { ignoreSearch: true })) ||
      (request.mode === 'navigate' ? await cache.match('./index.html') : undefined);
    return cached || network;
  })());
});

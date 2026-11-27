import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function offlineAppShell(): Plugin {
  return {
    name: 'offline-app-shell',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter((name) => !name.endsWith('.map'))
        .map((name) => `/${name}`)
      assets.push(
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/favicon.svg',
        '/examples/dragon.svg',
        '/examples/rabbit.svg',
        '/examples/flower.svg',
      )
      const worker = `
const CACHE = 'shadowplay-v1';
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  })));
});
`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker })
    },
  }
}

export default defineConfig({
  plugins: [react(), offlineAppShell()],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
})

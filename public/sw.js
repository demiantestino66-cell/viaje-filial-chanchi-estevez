const nombreCache = 'filial-publico-v1';
const sinConexion = '/sin-conexion.html';
const rutasPublicas = new Set(['/', '/beneficios']);

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(nombreCache).then((cache) => cache.add(sinConexion)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(caches.keys().then((claves) => Promise.all(claves
    .filter((clave) => clave.startsWith('filial-publico-') && clave !== nombreCache)
    .map((clave) => caches.delete(clave)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  const destino = new URL(request.url);
  if (request.mode !== 'navigate' || request.method !== 'GET' || destino.origin !== self.location.origin ||
    !rutasPublicas.has(destino.pathname)) return;
  evento.respondWith(fetch(request).catch(async () => (await caches.match(sinConexion)) ?? Response.error()));
});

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

self.addEventListener('message', event=>{
  if(event.data==='senal-android')event.ports[0]?.postMessage('ok');
});

async function pruebaAndroid(aviso){
  const codigo=aviso.tag.slice('prueba-privada-'.length);
  const informar=estado=>fetch('/api/recibo-temporal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({codigo,estado})}).catch(()=>{});
  const inicio=informar('recibido');
  try {
    await self.registration.showNotification(aviso.titulo,{body:aviso.texto,tag:aviso.tag,icon:'/logos/icon-192.png',data:{destino:'/#actualidad'}});
    const visibles=await self.registration.getNotifications({tag:aviso.tag});
    await informar(visibles.length?'visible':'aceptado');
  }catch{await informar('error');}
  await inicio;
}

self.addEventListener('push', event => {
  if(!event.data){
    event.waitUntil((async()=>{
      const cache=await caches.open('test-filial-android');
      const token=await cache.match('/acuse-privado');
      if(!token)return;
      const codigo=await token.text();
      await caches.delete('test-filial-android');
      await pruebaAndroid({tag:'prueba-privada-'+codigo,titulo:'3 · Señal recibida',texto:'Esta prueba llegó a tu Android.'});
    })());
    return;
  }
  const aviso = event.data.json();
  if(aviso?.tag?.startsWith('prueba-privada-')) {event.waitUntil(pruebaAndroid(aviso));return;}
  if (!aviso?.titulo || !aviso.texto) return;
  const destino = aviso.destino === '/#calendario' ? '/#calendario' : '/#actualidad';
  event.waitUntil(self.registration.showNotification(aviso.titulo, {
    body: aviso.texto, tag: aviso.tag, icon: '/logos/icon-192.png', data: { destino },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destino = event.notification.data?.destino === '/#calendario' ? '/#calendario' : '/#actualidad';
  event.waitUntil(self.clients.openWindow(destino));
});

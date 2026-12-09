// =====================================================================
//  GIM · sw.js — guarda la app en el dispositivo para abrirla sin conexión.
//  Al subir una versión nueva de index.html se actualiza sola: se ve en la
//  siguiente apertura. Cambia VERSION si quieres forzar la limpieza.
// =====================================================================
const VERSION = 'gim-sw-1';
const LIBS = 'gim-librerias';
const APP = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './supabase.min.js'];
// Librerías externas (versiones fijas, las mismas que usa index.html): se guardan aparte y no caducan.
const LIBRERIAS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
];
const HOSTS_LIB = ['cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // uno a uno: si falta un archivo (p. ej. supabase.min.js propio) no se cae la instalación
    await Promise.all(APP.map(async u => { try { const r = await fetch(u, { cache: 'reload' }); if (r.ok) await c.put(u, r); } catch (_) {} }));
    const l = await caches.open(LIBS);
    await Promise.all(LIBRERIAS.map(async u => { try { if (!(await l.match(u))) { const r = await fetch(u); if (r.ok) await l.put(u, r); } } catch (_) {} }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== LIBS) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) return;                 // datos: siempre a la red (la app gestiona la cola)
  if (HOSTS_LIB.includes(url.hostname)) {                            // librerías: la copia guardada manda
    e.respondWith((async () => {
      const g = await caches.match(req, { ignoreVary: true });
      if (g) return g;
      try {
        const r = await fetch(req);
        if (r.ok) { const cp = r.clone(); caches.open(LIBS).then(c => c.put(req, cp)); }
        return r;
      } catch (_) { return new Response('', { status: 504 }); }
    })());
    return;
  }
  if (url.origin !== location.origin) return;
  // App: se sirve al instante la copia guardada y se actualiza por detrás (con ?t=TOKEN también).
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const guardada = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    const red = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (guardada) { e.waitUntil(red); return guardada; }
    return (await red) || new Response('Sin conexión', { status: 503 });
  })());
});

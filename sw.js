/* UniSO PWA — service worker.
   Solo se registra en HTTPS público (ver js/11-fase-2-movil-y-arranque.js):
   en localhost/Live Server no se activa, para no cambiar el flujo de pruebas.
   Estrategia: precarga del app shell + red primero en navegación
   (actualizaciones al instante) y caché con revalidación en CSS/JS/iconos
   (abre sin conexión). Los datos del usuario NO pasan por aquí:
   viven en localStorage/IndexedDB del navegador. */
const CACHE = 'uniso-pwa-v2';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/01-base-y-componentes.css',
  './css/02-calendario-y-estudio.css',
  './css/03-encabezado-y-calendario-pastel.css',
  './css/04-temas-inicio-y-materia.css',
  './css/05-fases-1-y-2-movil.css',
  './css/06-materia-y-sincronizacion.css',
  './js/01-logica-pura-y-datos.js',
  './js/02-guardado-y-componentes.js',
  './js/03-inicio-materias-y-actividad.js',
  './js/04-apuntes-y-recursos.js',
  './js/05-ajustes-sincronizacion-y-pomodoro.js',
  './js/06-asistente-nova-y-render.js',
  './js/07-servicios-calendario-y-bandeja.js',
  './js/08-temario-estudio-y-proyectos.js',
  './js/09-inicio-calendario-y-materias-v19.js',
  './js/10-fase-1-pendientes-y-captura.js',
  './js/11-idiomas.js',
  './js/11-fase-2-movil-y-arranque.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      // Fase A.1: los esenciales (HTML/CSS/JS/manifiesto) NO se enmascaran:
      // si falta uno, la instalación falla en vez de quedar incompleta en
      // silencio. Solo los iconos son tolerantes. PWA completa = Fase B.
      .then(cache => Promise.all(SHELL.filter(u => !u.startsWith('./icons/')).map(u => cache.add(u)))
        .then(() => Promise.allSettled(SHELL.filter(u => u.startsWith('./icons/')).map(u => cache.add(u)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // IA externa y demás: directo a red

  if (request.mode === 'navigate') {
    // Red primero: si hay conexión, siempre la versión nueva.
    event.respondWith(
      fetch(request)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Recursos propios: caché al instante y revalidación en segundo plano.
  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

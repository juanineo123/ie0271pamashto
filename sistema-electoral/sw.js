// sw.js — guarda el sistema en la PC para que la urna funcione aunque se corte el internet.
// Solo actúa cuando el sistema se abre desde la web (https o localhost); desde una USB no hace falta.
// Estrategia: con internet trae siempre lo último; sin internet (o red muy lenta) usa la copia guardada.
// ⚠️ Cambia VERSION cada vez que publiques cambios del sistema: así todas las PCs reciben lo nuevo.
const VERSION = 'se-2026-12-13i';
const CACHE = `sistema-electoral-${VERSION}`;

const ARCHIVOS = [
    './',
    'index.html',
    'css/app.css',
    'css/tailwind.css',
    'js/onpe-logo.js',
    'js/nucleo.js',
    'js/acta.js',
    'js/ui.js',
    'js/asistente.js',
    'js/urna.js',
    'js/panel.js',
    'js/app.js',
    'img/escudo.svg',
    'img/favicon.svg',
    'img/onpe.jpg',
    'img/viciado.jpg',
    'img/votoenblanco.jpg',
    'vendor/jspdf.umd.min.js',
    'vendor/fontawesome/css/all.min.css',
    'vendor/fontawesome/webfonts/fa-solid-900.woff2',
    'vendor/fontawesome/webfonts/fa-regular-400.woff2',
    'vendor/fontawesome/webfonts/fa-brands-400.woff2',
    'vendor/jakarta/plus-jakarta-sans-latin-wght-normal.woff2'
];
// Logo de El Profe Caicedo para la pantalla de carga (solo existe dentro de la plataforma; fuera se ignora)
const LOGO_PLATAFORMA = new URL('../img/logo-badge.jpg', self.location.href).pathname;

self.addEventListener('install', event => {
    self.skipWaiting();
    event.waitUntil(caches.open(CACHE).then(cache =>
        // Uno por uno: si falta un archivo, los demás igual se guardan
        Promise.all(ARCHIVOS.concat(LOGO_PLATAFORMA).map(url => cache.add(new Request(url, { cache: 'reload' })).catch(() => null)))
    ));
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(nombres => Promise.all(nombres
                .filter(n => n.startsWith('sistema-electoral-') && n !== CACHE)
                .map(n => caches.delete(n))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    const base = new URL('./', self.location.href).pathname;
    if (!url.pathname.startsWith(base) && url.pathname !== LOGO_PLATAFORMA) return;

    // La página: cualquier visita a la carpeta se responde con index.html guardado
    const clave = req.mode === 'navigate' ? new URL('index.html', self.location.href).href : req;

    // Con internet: siempre lo último (y se actualiza la copia). Sin internet, o si la red tarda más de 3 s: la copia.
    event.respondWith(caches.open(CACHE).then(async cache => {
        const guardado = await cache.match(clave, { ignoreSearch: true });
        const deRed = fetch(req).then(resp => {
            if (resp && resp.ok && resp.type === 'basic') cache.put(clave, resp.clone());
            return resp;
        });
        if (!guardado) return deRed;
        event.waitUntil(deRed.catch(() => null));
        const espera = new Promise(resolve => setTimeout(() => resolve(guardado), 3000));
        return Promise.race([deRed.catch(() => guardado), espera]);
    }));
});

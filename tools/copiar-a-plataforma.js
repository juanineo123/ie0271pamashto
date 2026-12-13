// Integra el sistema electoral como MÓDULO NATIVO de la plataforma El Profe Caicedo
// (carpeta hermana elprofecaicedocopia/sistema-electoral). Uso: node tools/copiar-a-plataforma.js
//
// La copia de la plataforma no es idéntica a la independiente (USB / sitio del colegio):
//   - index.html lleva window.SE_PLATAFORMA = true → sin pantalla de carga propia, «Volver» al panel como los demás módulos.
//   - NO lleva service worker propio: lo precachea el de la plataforma (service-worker.js, URLS_TO_CACHE).
//     En su lugar se publica un sw.js de RETIRO que da de baja el que instalaron las versiones anteriores.
//   - Sin la guía (LEEME.md) ni el fuente de Tailwind.
const fs = require('fs');
const path = require('path');

const origen = path.join(__dirname, '..', 'sistema-electoral');
const destino = path.join(__dirname, '..', '..', 'elprofecaicedocopia', 'sistema-electoral');

if (!fs.existsSync(path.dirname(destino))) {
    console.error('No se encontró la plataforma en ' + path.dirname(destino));
    process.exit(1);
}
fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(origen, destino, { recursive: true, filter: src => !/(tailwind\.src\.css|LEEME\.md|sw\.js)$/.test(src) });

// 1. Marca de módulo de la plataforma
const indice = path.join(destino, 'index.html');
const html = fs.readFileSync(indice, 'utf8');
const marca = /^ *<!-- PLATAFORMA:.*-->\r?\n/m;
if (!marca.test(html)) throw new Error('No se encontró la marca <!-- PLATAFORMA: --> en index.html');
fs.writeFileSync(indice, html.replace(marca, '    <script>window.SE_PLATAFORMA = true; // módulo de El Profe Caicedo (tools/copiar-a-plataforma.js)</script>\n'));

// 2. sw.js de retiro: los equipos que abrieron la versión anterior lo descargan solos y queda dado de baja
fs.writeFileSync(path.join(destino, 'sw.js'), `// sw.js de RETIRO (plataforma El Profe Caicedo): el sistema electoral ya no tiene service worker propio;
// lo guarda el de la plataforma. Este archivo da de baja el que instalaron las versiones anteriores y borra su caché.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const nombres = await caches.keys();
        await Promise.all(nombres.filter(n => n.startsWith('sistema-electoral-')).map(n => caches.delete(n)));
        await self.registration.unregister();
    })());
});
`);
console.log('Sistema electoral integrado en ' + destino);

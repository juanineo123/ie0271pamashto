// Integra el sistema electoral como MÓDULO NATIVO de la plataforma El Profe Caicedo
// (carpeta hermana elprofecaicedocopia/sistema-electoral). Uso: node tools/copiar-a-plataforma.js
//
// La copia de la plataforma no es idéntica a la independiente (USB / sitio del colegio):
//   - index.html lleva window.SE_PLATAFORMA = true → sin pantalla de carga propia, «Volver» al panel como los demás módulos.
//   - NO lleva service worker propio: lo precachea el de la plataforma (service-worker.js, URLS_TO_CACHE).
//     En su lugar se publica un sw.js de RETIRO que da de baja el que instalaron las versiones anteriores.
//   - Sin la guía (LEEME.md) ni el fuente de Tailwind.
//   - Lleva el CANDADO PREMIUM de la plataforma (solo docentes premium; 15/12/2026).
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
// 1b. (15/12/2026) CANDADO PREMIUM de la plataforma (../candado-votaciones.js): solo premium; trial/vencido → modal de venta; mesa abierta nunca se bloquea
const CANDADO = "    <script>/* Candado premium (ver ../candado-votaciones.js): oculta el sistema hasta saber si es premium; con una mesa ABIERTA nunca. */try{var v=JSON.parse(localStorage.getItem('votaciones:acceso')||'null'),me=JSON.parse(localStorage.getItem('se2_mesa')||'null'),m=null;if(/^(localhost|127.0.0.1)$/.test(location.hostname)){var q=new URLSearchParams(location.search).get('modo');m=q==='real'?null:(q||sessionStorage.getItem('votaciones:modo'));}var abierta=!!(me&&me.estado==='abierta');if(!abierta&&(m?m!=='pagado':!(v&&v.pagado&&Date.now()-v.ts<6048e5)))document.documentElement.classList.add('cc-pendiente');}catch(e){document.documentElement.classList.add('cc-pendiente');}</script>\n    <style>html.cc-pendiente body>*:not(.ccp-capa),html.cc-bloqueado body>*:not(.ccp-capa){visibility:hidden}html.cc-pendiente body::after{content:'Verificando tu acceso…';position:fixed;left:50%;top:46%;transform:translate(-50%,-50%);color:#475569;font:700 15px system-ui,sans-serif}</style>\n    <script type=\"module\" src=\"../candado-votaciones.js?v=20261215a\"></script>\n";
fs.writeFileSync(indice, html.replace(marca, '    <script>window.SE_PLATAFORMA = true; // módulo de El Profe Caicedo (tools/copiar-a-plataforma.js)</script>\n' + CANDADO));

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

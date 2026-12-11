// Servidor local mínimo (sin dependencias) para ver el sitio en http://localhost:8080
// Uso: npm run serve   (o: node tools/servidor.js 8080)
const http = require('http');
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const puerto = Number(process.argv[2] || process.env.PORT || 8080);
const TIPOS = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
    '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8'
};

http.createServer((req, res) => {
    let ruta;
    try {
        ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (error) {
        res.writeHead(400).end();
        return;
    }
    let archivo = path.join(raiz, ruta);
    if (!archivo.startsWith(raiz) || /[\\/](node_modules|\.git)([\\/]|$)/.test(archivo)) {
        res.writeHead(403).end();
        return;
    }
    if (fs.existsSync(archivo) && fs.statSync(archivo).isDirectory()) archivo = path.join(archivo, 'index.html');
    fs.readFile(archivo, (error, data) => {
        if (error) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado');
            return;
        }
        res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(data);
    });
}).listen(puerto, () => console.log(`Sitio en http://localhost:${puerto}/  ·  Sistema electoral: http://localhost:${puerto}/sistema-electoral/`));

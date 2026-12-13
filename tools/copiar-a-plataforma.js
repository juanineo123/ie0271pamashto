// Copia el sistema electoral a la plataforma El Profe Caicedo (carpeta hermana elprofecaicedocopia/sistema-electoral).
// Uso: node tools/copiar-a-plataforma.js
// Recuerda subir la VERSION de sistema-electoral/sw.js cuando cambie el sistema.
const fs = require('fs');
const path = require('path');

const origen = path.join(__dirname, '..', 'sistema-electoral');
const destino = path.join(__dirname, '..', '..', 'elprofecaicedocopia', 'sistema-electoral');

if (!fs.existsSync(path.dirname(destino))) {
    console.error('No se encontró la plataforma en ' + path.dirname(destino));
    process.exit(1);
}
fs.rmSync(destino, { recursive: true, force: true });
// La guía (LEEME.md) es para el comité/desarrollador: no se publica en la plataforma
fs.cpSync(origen, destino, { recursive: true, filter: src => !/(tailwind\.src\.css|LEEME\.md)$/.test(src) });
console.log('Sistema electoral copiado a ' + destino);

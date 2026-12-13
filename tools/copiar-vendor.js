// Copia a sistema-electoral/vendor/ las librerías que el sistema necesita, para que funcione sin internet.
// Uso: npm run vendor (después de npm install)
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const nm = path.join(raiz, 'node_modules');
const destino = path.join(raiz, 'sistema-electoral', 'vendor');

function copiar(origen, dest) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(origen, dest);
    console.log('  ' + path.relative(raiz, dest));
}

fs.rmSync(destino, { recursive: true, force: true });

copiar(path.join(nm, 'jspdf/dist/jspdf.umd.min.js'), path.join(destino, 'jspdf.umd.min.js'));

const fa = path.join(nm, '@fortawesome/fontawesome-free');
copiar(path.join(fa, 'css/all.min.css'), path.join(destino, 'fontawesome/css/all.min.css'));
copiar(path.join(fa, 'LICENSE.txt'), path.join(destino, 'fontawesome/LICENSE.txt'));
for (const archivo of fs.readdirSync(path.join(fa, 'webfonts'))) {
    copiar(path.join(fa, 'webfonts', archivo), path.join(destino, 'fontawesome/webfonts', archivo));
}


const jakarta = path.join(nm, '@fontsource-variable/plus-jakarta-sans');
copiar(path.join(jakarta, 'files/plus-jakarta-sans-latin-wght-normal.woff2'), path.join(destino, 'jakarta/plus-jakarta-sans-latin-wght-normal.woff2'));
copiar(path.join(jakarta, 'LICENSE'), path.join(destino, 'jakarta/LICENSE'));

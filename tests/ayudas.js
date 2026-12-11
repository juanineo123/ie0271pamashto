// Ayudas compartidas por las pruebas: recorren el sistema como lo haría el comité o un alumno.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { expect } = require('@playwright/test');

const URL_SISTEMA = '/sistema-electoral/index.html';
const PIN = '2580';
const CLAVE = 'mesa7';

// Registra errores de JavaScript y archivos que no cargan; al final de cada prueba deben estar vacíos
function vigilar(page) {
    const errores = [];
    page.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
    page.on('response', r => { if (r.status() >= 400) errores.push(`HTTP ${r.status()} ${r.url()}`); });
    page.on('requestfailed', r => errores.push(`falló ${r.url()} (${r.failure() && r.failure().errorText})`));
    return errores;
}

async function instalar(page, opciones = {}) {
    const o = {
        colegio: 'I.E. N.° 123 San Martín', titulo: 'Elecciones del Municipio Escolar 2027', fecha: '2027-04-15', periodo: 'Gestión 2027',
        listas: ['Unidos por el Cambio', 'Juventud en Acción'], mesa: 'Mesa 01', pin: PIN, clave: CLAVE, onpe: false, ...opciones
    };
    await page.goto(o.url || URL_SISTEMA);
    await page.click('#as-nuevo');
    await page.fill('#as-colegio', o.colegio);
    await page.click('#as-siguiente');
    await page.fill('#as-titulo', o.titulo);
    await page.fill('#as-fecha', o.fecha);
    await page.fill('#as-periodo', o.periodo);
    if (o.onpe) await page.check('#as-onpe');
    await page.click('#as-siguiente');
    for (let i = 0; i < o.listas.length; i++) {
        if (i >= 2) await page.click('#as-agregar-lista');
        await page.fill(`#as-listas .lista-card[data-index="${i}"] [data-campo="nombre"]`, o.listas[i]);
        await page.fill(`#as-listas .lista-card[data-index="${i}"] [data-campo="propuestas"]`, `Propuesta A de ${o.listas[i]}\nPropuesta B`);
    }
    await page.click('#as-siguiente');
    await page.fill('#as-presidente', 'Ana María Torres Ríos');
    await page.fill('#as-secretario', 'Luis Alberto Quispe Mamani');
    await page.fill('#as-vocal', 'Rosa Elena Huamán Paz');
    await page.click('#as-siguiente');
    await page.fill('#as-pin', o.pin);
    await page.fill('#as-pin2', o.pin);
    await page.fill('#as-clave', o.clave);
    await page.fill('#as-clave2', o.clave);
    await page.click('#as-siguiente');
    await page.fill('#as-mesa', o.mesa);
    await page.click('#as-siguiente');
    await expect(page.locator('.as-paso[data-paso="7"]')).toBeVisible();
    await page.click('#as-siguiente');
    await expect(page.locator('#vista-panel')).toBeVisible();
}

async function abrirMesa(page) {
    await page.click('#vista-panel [data-accion="abrir"]');
    await page.click('#cc-aceptar');
    await expect(page.locator('#vista-urna')).toBeVisible();
}

async function votar(page, indice, clave = CLAVE) {
    await page.locator('#ur-opciones .opcion-voto').nth(indice).click();
    await page.click('#ur-confirmar');
    await page.click('#cv-confirmar');
    await expect(page.locator('#capa-bloqueo')).toBeVisible();
    if (clave) {
        await page.fill('#cb-clave', clave);
        await page.click('#cb-form button[type=submit]');
        await expect(page.locator('#capa-bloqueo')).toBeHidden();
    }
}

async function entrarPanelDesdeUrna(page, pin = PIN) {
    const bloqueada = await page.locator('#capa-bloqueo').isVisible();
    await page.locator(bloqueada ? '#capa-bloqueo .ur-comite-btn' : '#ur-comite').click();
    await page.fill('#cp-pin', pin);
    await page.click('#cp-form button[type=submit]');
    await expect(page.locator('#vista-panel')).toBeVisible();
}

async function entrarPanel(page, pin = PIN) {
    await page.fill('#ac-pin', pin);
    await page.click('#ac-form button[type=submit]');
    await expect(page.locator('#vista-panel')).toBeVisible();
}

// Ejecuta una acción que descarga un archivo y devuelve { nombre, ruta, contenido }
async function descargar(page, accion) {
    const [download] = await Promise.all([page.waitForEvent('download'), accion()]);
    const ruta = path.join(os.tmpdir(), `se2-${Date.now()}-${Math.random().toString(16).slice(2)}-${download.suggestedFilename()}`);
    await download.saveAs(ruta);
    return { nombre: download.suggestedFilename(), ruta, contenido: fs.readFileSync(ruta) };
}

async function cerrarMesa(page) {
    await page.click('#vista-panel [data-accion="cerrar"]');
    await page.fill('#cc-palabra', 'CERRAR');
    return descargar(page, () => page.click('#cc-aceptar'));
}

const paginasPdf = buffer => (buffer.toString('latin1').match(/\/Type \/Page[^s]/g) || []).length;

function guardarJson(data, nombre) {
    const ruta = path.join(os.tmpdir(), `se2-${Date.now()}-${Math.random().toString(16).slice(2)}-${nombre}`);
    fs.writeFileSync(ruta, JSON.stringify(data));
    return ruta;
}

const leerLocal = (page, clave) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), clave);

module.exports = {
    URL_SISTEMA, PIN, CLAVE, vigilar, instalar, abrirMesa, votar, entrarPanelDesdeUrna, entrarPanel,
    descargar, cerrarMesa, paginasPdf, guardarJson, leerLocal
};

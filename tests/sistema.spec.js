// Criterios de aceptación del Sistema Electoral Escolar.
const { test, expect } = require('@playwright/test');
const crypto = require('crypto');
const A = require('./ayudas');

let errores;
test.beforeEach(({ page }) => { errores = A.vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de JavaScript o archivos que no cargaron').toEqual([]); });

test('PC limpia: aparece la portada de instalación sin datos de ningún colegio', async ({ page }) => {
    await page.goto(A.URL_SISTEMA);
    // Fuera de la plataforma, la pantalla de carga no pide el logo de El Profe Caicedo y se va sola
    await expect(page.locator('html')).toHaveClass(/fuera-plataforma/);
    await expect(page.locator('#arranque')).toHaveCount(0);
    await expect(page.locator('#as-bienvenida')).toBeVisible();
    const texto = await page.locator('body').innerText();
    expect(texto).not.toContain('Pamashto');
    expect(texto).not.toContain('LA VOZ ESTUDIANTIL');
    await page.click('#as-nuevo');
    await expect(page.locator('#as-colegio')).toHaveValue('');
});

test('El asistente valida cada paso y termina en el panel con las claves cifradas', async ({ page }) => {
    await page.goto(A.URL_SISTEMA);
    await page.click('#as-nuevo');
    await page.click('#as-siguiente');
    await expect(page.locator('#as-error')).toContainText('nombre del colegio');
    await A.instalar(page);
    await expect(page.locator('#pa-colegio')).toHaveText('I.E. N.° 123 San Martín');
    await expect(page.locator('#pa-estado')).toContainText('Preparada');
    const crudo = await page.evaluate(() => localStorage.getItem('se2_config'));
    expect(crudo).not.toContain(A.PIN);
    expect(crudo).not.toContain(A.CLAVE);
    expect(await page.evaluate(() => localStorage.getItem('se2_borrador'))).toBeNull();
});

test('El asistente rechaza PIN débiles, PIN distintos y PIN igual a la clave', async ({ page }) => {
    await page.goto(A.URL_SISTEMA);
    await page.click('#as-nuevo');
    await page.fill('#as-colegio', 'Colegio Prueba');
    await page.click('#as-siguiente');
    await page.fill('#as-titulo', 'Elecciones');
    await page.click('#as-siguiente');
    await page.fill('#as-listas .lista-card[data-index="0"] [data-campo="nombre"]', 'Lista A');
    await page.fill('#as-listas .lista-card[data-index="1"] [data-campo="nombre"]', 'lista a');
    await page.click('#as-siguiente');
    await expect(page.locator('#as-error')).toContainText('dos listas llamadas');
    await page.fill('#as-listas .lista-card[data-index="1"] [data-campo="nombre"]', 'Lista B');
    await page.click('#as-siguiente');
    await page.fill('#as-presidente', 'Presidenta Uno');
    await page.fill('#as-secretario', 'Secretario Dos');
    await page.fill('#as-vocal', 'Vocal Tres');
    await page.click('#as-siguiente');
    const intentar = async (pin, pin2, clave, clave2) => {
        await page.fill('#as-pin', pin); await page.fill('#as-pin2', pin2);
        await page.fill('#as-clave', clave); await page.fill('#as-clave2', clave2);
        await page.click('#as-siguiente');
    };
    await intentar('1111', '1111', 'abc', 'abc');
    await expect(page.locator('#as-error')).toContainText('fácil de adivinar');
    await intentar('2580', '2581', 'abc', 'abc');
    await expect(page.locator('#as-error')).toContainText('no coinciden');
    await intentar('2580', '2580', '2580', '2580');
    await expect(page.locator('#as-error')).toContainText('distintos');
    await intentar('2580', '2580', 'abc', 'abc');
    await expect(page.locator('.as-paso[data-paso="6"]')).toBeVisible();
});

test('El avance del asistente se conserva al recargar', async ({ page }) => {
    await page.goto(A.URL_SISTEMA);
    await page.click('#as-nuevo');
    await page.fill('#as-colegio', 'Colegio Recargado');
    await page.click('#as-siguiente');
    await page.reload();
    await expect(page.locator('#as-aviso')).toContainText('instalación sin terminar');
    await page.click('#as-continuar');
    await expect(page.locator('.as-paso[data-paso="2"]')).toBeVisible();
    await page.click('#as-atras');
    await expect(page.locator('#as-colegio')).toHaveValue('Colegio Recargado');
});

test('Votar y recargar (F5) mantiene la urna bloqueada hasta la clave de mesa', async ({ page }) => {
    await A.instalar(page);
    await A.abrirMesa(page);
    await A.votar(page, 0, null);
    await page.reload();
    await expect(page.locator('#capa-bloqueo')).toBeVisible();
    // Votar con la urna bloqueada no es posible ni llamando al sistema directamente
    const forzado = await page.evaluate(() => { try { SE.store.emitirVoto(SE.store.leer().config, 1); return 'votó'; } catch (e) { return e.message; } });
    expect(forzado).toBe('URNA_BLOQUEADA');
    await page.fill('#cb-clave', 'equivocada');
    await page.click('#cb-form button[type=submit]');
    await expect(page.locator('#cb-error')).toHaveText('Clave incorrecta.');
    await page.fill('#cb-clave', A.CLAVE);
    await page.click('#cb-form button[type=submit]');
    await expect(page.locator('#capa-bloqueo')).toBeHidden();
    const mesa = await A.leerLocal(page, 'se2_mesa');
    expect(Object.values(mesa.votos).reduce((a, b) => a + b, 0)).toBe(1);
    expect(mesa.registro).toHaveLength(1);
});

test('La espera por claves de mesa equivocadas resiste F5 y Enter vacío no cuenta como intento', async ({ page }) => {
    await A.instalar(page);
    await A.abrirMesa(page);
    await A.votar(page, 0, null);
    // Enter con el campo vacío: solo pide la clave
    for (let i = 0; i < 6; i++) await page.click('#cb-form button[type=submit]');
    await expect(page.locator('#cb-error')).toHaveText('Escribe la clave de mesa.');
    for (let i = 0; i < 5; i++) {
        await page.fill('#cb-clave', `mal${i}`);
        await page.click('#cb-form button[type=submit]');
    }
    await expect(page.locator('#cb-error')).toContainText('espera 30 segundos');
    await page.reload();
    await page.fill('#cb-clave', A.CLAVE);
    await page.click('#cb-form button[type=submit]');
    await expect(page.locator('#cb-error')).toContainText('Espera');
    await expect(page.locator('#capa-bloqueo')).toBeVisible();
    // Un reloj atrasado (espera absurda) no deja la urna bloqueada para siempre
    await page.evaluate(() => localStorage.setItem('se2_intentos', JSON.stringify({ clave: { fallos: 0, hasta: Date.now() + 86400000 } })));
    await page.fill('#cb-clave', A.CLAVE);
    await page.click('#cb-form button[type=submit]');
    await expect(page.locator('#capa-bloqueo')).toBeHidden();
});

test('Al editar, la clave de mesa no puede quedar igual al PIN guardado', async ({ page }) => {
    await A.instalar(page);
    await page.click('#pa-editar');
    for (let i = 0; i < 4; i++) await page.click('#as-siguiente');
    await page.fill('#as-clave', A.PIN);
    await page.fill('#as-clave2', A.PIN);
    await page.click('#as-siguiente');
    await expect(page.locator('#as-error')).toHaveText('La clave de mesa no puede ser igual al PIN del comité.');
});

test('Restablecer el sistema no deja datos de la elección anterior', async ({ page }) => {
    await A.instalar(page);
    await A.descargar(page, () => page.click('#pa-respaldo'));
    await page.click('#pa-restablecer');
    await page.fill('#cc-palabra', 'BORRAR');
    await page.click('#cc-aceptar');
    await expect(page.locator('#as-bienvenida')).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('se2_')))).toEqual([]);
});

test('El alumno no ve resultados ni entra al panel sin el PIN', async ({ page }) => {
    await A.instalar(page);
    await A.abrirMesa(page);
    await A.votar(page, 1);
    await expect(page.locator('#vista-panel')).toBeHidden();
    await expect(page.locator('#vista-urna')).not.toContainText('Resultados');
    // Recargar en la urna no lleva al panel
    await page.reload();
    await expect(page.locator('#vista-urna')).toBeVisible();
    await expect(page.locator('#vista-panel')).toBeHidden();
    // PIN incorrecto y espera después de 5 intentos
    await page.click('#ur-comite');
    for (let i = 0; i < 5; i++) {
        await page.fill('#cp-pin', '9999');
        await page.click('#cp-form button[type=submit]');
    }
    await expect(page.locator('#cp-error')).toContainText('espera 30 segundos');
    await page.fill('#cp-pin', A.PIN);
    await page.click('#cp-form button[type=submit]');
    await expect(page.locator('#cp-error')).toContainText('Espera');
    await expect(page.locator('#vista-panel')).toBeHidden();
    // Recargar (F5) no reinicia la espera
    await page.reload();
    await page.click('#ur-comite');
    await page.fill('#cp-pin', A.PIN);
    await page.click('#cp-form button[type=submit]');
    await expect(page.locator('#cp-error')).toContainText('Espera');
    await expect(page.locator('#vista-panel')).toBeHidden();
    // Pasados los 30 segundos (se simula borrando la espera), el PIN correcto funciona
    await page.evaluate(() => localStorage.removeItem('se2_intentos'));
    // Con la mesa abierta, ni el comité ve resultados parciales
    await page.reload();
    await A.entrarPanelDesdeUrna(page);
    await expect(page.locator('#pa-resultados')).toContainText('Los resultados se muestran al cerrar la mesa');
    await expect(page.locator('#pa-votos')).toHaveText('1');
});

test('Recargar el panel vuelve a pedir el PIN', async ({ page }) => {
    await A.instalar(page);
    await page.reload();
    await expect(page.locator('#vista-acceso')).toBeVisible();
    await page.fill('#ac-pin', '0000');
    await page.click('#ac-form button[type=submit]');
    await expect(page.locator('#ac-error')).toHaveText('PIN incorrecto.');
    await A.entrarPanel(page);
    await page.click('#pa-salir');
    await expect(page.locator('#vista-acceso')).toBeVisible();
});

test('Funciona sin internet: estilos, íconos, fuente y PDF son locales', async ({ page, context }) => {
    const externas = [];
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') return route.continue();
        externas.push(url.href);
        return route.abort();
    });
    await A.instalar(page);
    const fondo = await page.locator('#pa-salir').evaluate(el => getComputedStyle(el.closest('header')).backgroundColor);
    expect(fondo).not.toBe('rgba(0, 0, 0, 0)');
    const fuentes = await page.evaluate(async () => {
        await document.fonts.ready;
        return { letra: document.fonts.check('16px "Plus Jakarta Sans"'), iconos: document.fonts.check('900 16px "Font Awesome 6 Free"') };
    });
    expect(fuentes).toEqual({ letra: true, iconos: true });
    await A.abrirMesa(page);
    await A.votar(page, 0);
    await A.entrarPanelDesdeUrna(page);
    await A.cerrarMesa(page);
    const pdf = await A.descargar(page, () => page.click('#vista-panel [data-accion="acta-pdf"]'));
    expect(pdf.contenido.subarray(0, 4).toString()).toBe('%PDF');
    expect(externas).toEqual([]);
});

test('Funciona abierto como archivo (por ejemplo, desde una USB) sin servidor', async ({ page }) => {
    const archivo = require('url').pathToFileURL(require('path').join(__dirname, '..', 'sistema-electoral', 'index.html')).href;
    await A.instalar(page, { url: archivo });
    const fuentes = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('900 16px "Font Awesome 6 Free"'); });
    expect(fuentes).toBe(true);
    await A.abrirMesa(page);
    await A.votar(page, 0, null);
    await page.reload();
    await expect(page.locator('#capa-bloqueo')).toBeVisible();
    await page.fill('#cb-clave', A.CLAVE);
    await page.click('#cb-form button[type=submit]');
    await expect(page.locator('#capa-bloqueo')).toBeHidden();
    await A.entrarPanelDesdeUrna(page);
    await A.cerrarMesa(page);
    const pdf = await A.descargar(page, () => page.click('#vista-panel [data-accion="acta-pdf"]'));
    expect(A.paginasPdf(pdf.contenido)).toBe(1);
});

test('Con 8 listas el acta de la mesa (con firmas) cabe en una hoja', async ({ page }) => {
    const listas = ['Lista Uno', 'Lista Dos', 'Lista Tres', 'Lista Cuatro', 'Lista Cinco', 'Lista Seis', 'Lista Siete', 'Lista Ocho con un nombre bastante largo'];
    await A.instalar(page, { listas });
    await expect(page.locator('#pa-config')).toContainText('Lista Ocho');
    await A.abrirMesa(page);
    for (const i of [0, 0, 7, 3, 8, 9]) await A.votar(page, i);
    await A.entrarPanelDesdeUrna(page);
    await A.cerrarMesa(page);
    await expect(page.locator('#pa-resultados')).toContainText('Lista Uno');
    const pdf = await A.descargar(page, () => page.click('#vista-panel [data-accion="acta-pdf"]'));
    expect(A.paginasPdf(pdf.contenido)).toBe(1);
    const texto = pdf.contenido.toString('latin1');
    expect(texto).toContain('ANA MAR');           // firmas del comité
    expect(texto).toContain('CON ASISTENCIA T');    // sello de la ONPE: siempre
});

test('El sello de la ONPE aparece siempre: en la portada, la cédula, el panel y el acta', async ({ page }) => {
    await page.goto(A.URL_SISTEMA);
    await expect(page.locator('#vista-asistente .sello-onpe:visible').first()).toContainText('asistencia técnica');
    await page.click('#as-nuevo');
    await expect(page.locator('#as-onpe')).toHaveCount(0);   // ya no es una opción
    await A.instalar(page);
    await expect(page.locator('#vista-panel .sello-onpe:visible')).toHaveCount(1);
    await A.abrirMesa(page);
    await expect(page.locator('#ur-panel-votar .sello-onpe')).toBeVisible();
    await A.votar(page, 0);
    await A.entrarPanelDesdeUrna(page);
    await A.cerrarMesa(page);
    const pdf = await A.descargar(page, () => page.click('#vista-panel [data-accion="acta-pdf"]'));
    const texto = pdf.contenido.toString('latin1');
    expect(texto).toContain('CON ASISTENCIA T');
    expect(texto).not.toContain('VALIDADO');
});

test('Una segunda PC importa la configuración y el mismo PIN funciona', async ({ page, browser }) => {
    await A.instalar(page);
    const config = await A.descargar(page, () => page.click('#pa-exportar-config'));

    const pc2 = await browser.newContext();
    const page2 = await pc2.newPage();
    const errores2 = A.vigilar(page2);
    await page2.goto(A.URL_SISTEMA);
    await page2.setInputFiles('#as-importar-archivo', config.ruta);
    await expect(page2.locator('.as-paso[data-paso="6"]')).toBeVisible();
    await page2.fill('#as-mesa', 'Mesa 02');
    await page2.click('#as-siguiente');
    await page2.click('#as-siguiente');
    await expect(page2.locator('#pa-colegio')).toHaveText('I.E. N.° 123 San Martín');
    await expect(page2.locator('#pa-mesa')).toContainText('Mesa 02');
    await page2.click('#pa-salir');
    await A.entrarPanel(page2);
    const [c1, c2] = [await A.leerLocal(page, 'se2_config'), await A.leerLocal(page2, 'se2_config')];
    expect(c2.id).toBe(c1.id);
    expect(errores2).toEqual([]);
    await pc2.close();
});

test('Consolidación: suma 3 mesas y no suma actas alteradas ni de otra elección', async ({ page, browser }) => {
    await A.instalar(page, { mesa: 'Mesa Principal' });
    const config = await A.descargar(page, () => page.click('#pa-exportar-config'));

    async function mesaRemota(nombre, votos) {
        const ctx = await browser.newContext();
        const p = await ctx.newPage();
        await p.goto(A.URL_SISTEMA);
        await p.setInputFiles('#as-importar-archivo', config.ruta);
        await p.fill('#as-mesa', nombre);
        await p.click('#as-siguiente');
        await p.click('#as-siguiente');
        await A.abrirMesa(p);
        for (const i of votos) await A.votar(p, i);
        await A.entrarPanelDesdeUrna(p);
        const acta = await A.cerrarMesa(p);
        await ctx.close();
        return acta;
    }
    // Lista 1 (índice 0), Lista 2 (1), blanco (2), viciado (3)
    const actaB = await mesaRemota('Mesa B', [0, 1, 1, 2]);
    const actaC = await mesaRemota('Mesa C', [0, 0, 3]);

    await A.abrirMesa(page);
    for (const i of [0, 1]) await A.votar(page, i);
    await A.entrarPanelDesdeUrna(page);
    await A.cerrarMesa(page);

    await page.setInputFiles('#pa-actas-archivo', [actaB.ruta, actaC.ruta]);
    await expect(page.locator('#pa-consolidado')).toContainText('3 mesas verificadas');
    await expect(page.locator('#pa-consolidado')).toContainText('9 votos en total');

    // Acta alterada: se cambian los votos de la Mesa B y se presenta como otra mesa
    const alterada = JSON.parse(actaB.contenido.toString());
    alterada.mesa = { id: 'M-AAAAAAAAAAAA', nombre: 'Mesa Falsa' };
    alterada.votos['1'] = 50;
    alterada.total = 53;
    alterada.registros = 53;
    await page.setInputFiles('#pa-actas-archivo', A.guardarJson(alterada, 'acta-falsa.json'));
    await expect(page.locator('#pa-consolidado')).toContainText('No verificada');
    await expect(page.locator('#pa-consolidado')).toContainText('9 votos en total');

    // Acta de otra elección: se rechaza
    const otra = { ...alterada, eleccion: 'EL-000000000000', mesa: { id: 'M-BBBBBBBBBBBB', nombre: 'Otra' } };
    await page.setInputFiles('#pa-actas-archivo', A.guardarJson(otra, 'acta-otra.json'));
    await expect(page.locator('#toast')).toContainText('otra elección');
    await expect(page.locator('#pa-consolidado')).not.toContainText('Otra');

    const pdf = await A.descargar(page, () => page.click('#pa-acta-general'));
    expect(A.paginasPdf(pdf.contenido)).toBeGreaterThanOrEqual(2);
    const texto = pdf.contenido.toString('latin1');
    expect(texto).toContain('ACTA GENERAL DE RESULTADOS');
    expect(texto).toContain('NO VERIFICADA');
});

test('Si alguien altera el conteo en el navegador, el panel lo detecta', async ({ page }) => {
    await A.instalar(page);
    await A.abrirMesa(page);
    await A.votar(page, 0);
    await page.evaluate(() => {
        const mesa = JSON.parse(localStorage.getItem('se2_mesa'));
        mesa.votos['2'] = (mesa.votos['2'] || 0) + 10;
        localStorage.setItem('se2_mesa', JSON.stringify(mesa));
    });
    await page.reload();
    await A.entrarPanelDesdeUrna(page);
    await expect(page.locator('#pa-avisos')).toContainText('no coincide');
    await A.cerrarMesa(page);
    await expect(page.locator('#pa-consolidado')).toContainText('No verificada');
});

test('Datos dañados: la página no se cae y el comité puede recuperarse', async ({ page }) => {
    await A.instalar(page);
    await page.evaluate(() => localStorage.setItem('se2_mesa', '{roto'));
    await page.reload();
    await expect(page.locator('#vista-acceso')).toBeVisible();
    await A.entrarPanel(page);
    await expect(page.locator('#pa-avisos')).toContainText('dañados');
    await page.click('#pa-avisos [data-accion="reparar"]');
    await page.fill('#cc-palabra', 'REPARAR');
    await page.click('#cc-aceptar');
    await expect(page.locator('#pa-estado')).toContainText('Preparada');
    expect(await page.evaluate(() => localStorage.getItem('se2_datos_danados'))).toContain('{roto');

    await page.evaluate(() => localStorage.setItem('se2_config', 'no es json'));
    await page.reload();
    await expect(page.locator('#as-aviso')).toContainText('dañada');
});

test('Respaldo: se descarga y se restaura en otra PC con votos e historial', async ({ page, browser }) => {
    await A.instalar(page);
    await A.abrirMesa(page);
    await A.votar(page, 0);
    await A.votar(page, 1);
    await A.entrarPanelDesdeUrna(page);
    const respaldo = await A.descargar(page, () => page.click('#pa-respaldo'));

    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(A.URL_SISTEMA);
    await p.setInputFiles('#as-restaurar-archivo', respaldo.ruta);
    await p.fill('#cc-palabra', 'RESTAURAR');
    await p.click('#cc-aceptar');
    await expect(p.locator('#vista-urna')).toBeVisible();
    await A.entrarPanelDesdeUrna(p);
    await expect(p.locator('#pa-votos')).toHaveText('2');
    await ctx.close();
});

test('Nueva votación: archiva en el historial y deja el conteo en cero', async ({ page }) => {
    await A.instalar(page);
    await A.abrirMesa(page);
    await A.votar(page, 0);
    await A.entrarPanelDesdeUrna(page);
    await A.cerrarMesa(page);
    // Un acta de otra mesa agregada en esta votación
    await page.evaluate(() => {
        const st = SE.store.leer();
        const otra = SE.store.crearActa(st.config, { ...st.mesa, id: 'M-0000000000AA', nombre: 'Mesa 02' });
        const repetida = SE.store.crearActa(st.config, { ...st.mesa, id: 'M-0000000000BB', nombre: 'mesa 01' });
        SE.store.guardarConsolidado([otra, repetida]);
        SE.panel.refrescar();
    });
    await expect(page.locator('#pa-consolidado')).toContainText('Mesa 02');
    await expect(page.locator('#pa-consolidado')).toContainText('Hay mesas distintas con el mismo nombre');
    await expect(page.locator('#pa-consolidado .chip', { hasText: 'nombre repetido' })).toHaveCount(2);
    await page.click('#vista-panel [data-accion="archivar"]');
    await page.fill('#cc-palabra', 'ARCHIVAR');
    await page.click('#cc-aceptar');
    await expect(page.locator('#pa-estado')).toContainText('Preparada');
    await expect(page.locator('#pa-votos')).toHaveText('0');
    // Las actas de la votación anterior no se suman a la nueva
    await expect(page.locator('#pa-consolidado')).toContainText('Aún no hay actas');
    await expect(page.locator('#pa-historial')).toContainText('1 voto');
    const pdf = await A.descargar(page, () => page.click('#pa-imprimir-historial'));
    expect(pdf.contenido.subarray(0, 4).toString()).toBe('%PDF');
});

test('Migración: conserva los votos y el historial de la versión anterior', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => {
        localStorage.setItem('config_sistema', JSON.stringify({ pcName: 'PC 05', presidente: 'Carmen Soto Vela', secretario: 'Jorge Ruiz Paz', vocal: 'Elena Díaz Mori' }));
        localStorage.setItem('elecciones_votos', JSON.stringify({ 1: 2, 2: 1, 3: 0, 4: 0 }));
        localStorage.setItem('elecciones_historial', JSON.stringify([{ date: '2026-12-10T15:00:00.000Z', pcName: 'PC 05', totalVotes: 4, votes: { 1: 1, 2: 3 } }]));
        localStorage.setItem('pc_name', 'PC 05');
    });
    await page.goto(A.URL_SISTEMA);
    await expect(page.locator('#as-aviso')).toContainText('3 votos');
    await page.click('#as-continuar');
    await expect(page.locator('#as-colegio')).toHaveValue('I.E. 0271 Pamashto · Lamas');
    await page.click('#as-siguiente');
    await page.click('#as-siguiente');
    await expect(page.locator('#as-listas-bloqueo')).toBeVisible();
    await expect(page.locator('#as-agregar-lista')).toBeHidden();
    await page.click('#as-siguiente');
    await expect(page.locator('#as-presidente')).toHaveValue('Carmen Soto Vela');
    await page.click('#as-siguiente');
    await page.fill('#as-pin', A.PIN); await page.fill('#as-pin2', A.PIN);
    await page.fill('#as-clave', A.CLAVE); await page.fill('#as-clave2', A.CLAVE);
    await page.click('#as-siguiente');
    await expect(page.locator('#as-mesa')).toHaveValue('PC 05');
    await page.click('#as-siguiente');
    await page.click('#as-siguiente');
    await expect(page.locator('#vista-panel')).toBeVisible();
    await expect(page.locator('#pa-votos')).toHaveText('3');
    await expect(page.locator('#pa-estado')).toContainText('Abierta');
    await expect(page.locator('#pa-avisos')).toContainText('versión anterior');
    await expect(page.locator('#pa-historial')).toContainText('PC 05');
    await expect(page.locator('#pa-avisos')).not.toContainText('no coincide');
    // Las imágenes del colegio se siguen viendo desde la carpeta nueva
    const insignia = await page.locator('#pa-insignia').evaluate(img => img.naturalWidth);
    expect(insignia).toBeGreaterThan(0);
});

test('La página antigua elecciones.html lleva al sistema nuevo', async ({ page }) => {
    await page.goto('/elecciones.html');
    await expect(page).toHaveURL(/sistema-electoral\/index\.html$/);
    await expect(page.locator('#as-bienvenida')).toBeVisible();
});

test('Lo que escriben los usuarios no ejecuta código (XSS)', async ({ page }) => {
    const malicioso = '<img src=x onerror="window.__xss=1">';
    await A.instalar(page, { colegio: `Colegio ${malicioso}`.slice(0, 80), listas: [malicioso, 'Lista Normal'] });
    await A.abrirMesa(page);
    await expect(page.locator('#ur-opciones')).toContainText('<img src=x');
    await page.click('#ur-tab-candidatos');
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    // El fallo de carga de la imagen "x" no existe porque nunca se creó la etiqueta
    expect(errores.filter(e => /\/x$/.test(e))).toEqual([]);
});

test('El SHA-256 propio coincide con el estándar', async ({ page }) => {
    await page.goto(A.URL_SISTEMA);
    for (const texto of ['', 'abc', 'ñandú|2580', 'x'.repeat(200)]) {
        const propio = await page.evaluate(t => SE.util.sha256(t), texto);
        expect(propio).toBe(crypto.createHash('sha256').update(texto, 'utf8').digest('hex'));
    }
});

test('Publicado en la web: si se corta el internet, recargar la urna sigue funcionando', async ({ page, context }) => {
    await page.goto(A.URL_SISTEMA);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await A.instalar(page);
    await A.abrirMesa(page);
    await A.votar(page, 0, null);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#capa-bloqueo')).toBeVisible();
    await page.fill('#cb-clave', A.CLAVE);
    await page.click('#cb-form button[type=submit]');
    await A.votar(page, 1);
    const fuentes = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('900 16px "Font Awesome 6 Free"'); });
    expect(fuentes).toBe(true);
    const mesa = await A.leerLocal(page, 'se2_mesa');
    expect(mesa.registro).toHaveLength(2);
    await context.setOffline(false);
});

test('Abierto desde la plataforma: el comité puede volver a ella; «Bloquear panel» pide el PIN otra vez', async ({ page }) => {
    // En la plataforma existe /img/logo-badge.jpg (logo de El Profe Caicedo); aquí se simula con otra imagen
    await page.context().route('**/img/logo-badge.jpg', route => route.fulfill({ path: require('path').join(__dirname, '..', 'imagen', 'insignia.jpg'), contentType: 'image/jpeg' }));
    await page.goto('/index.html');                        // hace de «dashboard.html» de la plataforma
    await page.evaluate(() => sessionStorage.setItem('se2_volver', '/dashboard.html'));
    await page.goto(A.URL_SISTEMA);
    await expect(page.locator('#arranque .ar-epc')).toBeVisible();                       // pantalla de carga con El Profe Caicedo
    await expect(page.locator('#arranque')).toHaveCount(0);                              // y se va sola al estar listo
    await A.instalar(page);
    await expect(page.locator('#pa-volver')).toBeVisible();
    await expect(page.locator('#pa-volver')).toHaveAttribute('href', '/dashboard.html');
    await page.click('#pa-salir');
    await expect(page.locator('#vista-acceso')).toBeVisible();
    await expect(page.locator('#ac-volver')).toBeVisible();
    await A.entrarPanel(page);
    await A.abrirMesa(page);
    await expect(page.locator('#vista-urna a[href$="dashboard.html"]')).toHaveCount(0);   // el alumno no tiene salida
});

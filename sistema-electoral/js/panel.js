// panel.js
// Panel del comité electoral (protegido con PIN): abrir y cerrar la mesa, resultados, actas,
// consolidación de varias mesas, historial, configuración y respaldos.

(function () {
    'use strict';
    const SE = window.SE;
    const U = SE.util;
    const S = SE.store;
    const $ = id => document.getElementById(id);
    const CLAVE_ULTIMO_RESPALDO = S.KEYS.ultimoRespaldo;

    let estado = null;
    let config = null;

    function mostrar(nuevoEstado) {
        estado = nuevoEstado;
        config = estado.config;
        SE.ui.mostrarVista('panel');
        SE.ui.aplicarTema(config.color);
        document.title = `Panel del comité · ${config.colegio}`;
        render();
    }

    function refrescar() {
        estado = S.leer();
        config = estado.config;
        if (!config) {
            SE.app.ruta();
            return;
        }
        render();
    }

    function render() {
        $('pa-insignia').src = config.insignia || 'img/escudo.svg';
        $('pa-colegio').textContent = config.colegio;
        $('pa-titulo').textContent = config.titulo;
        $('pa-mesa').innerHTML = `<i class="fas fa-desktop"></i>${U.esc(estado.mesa ? (estado.mesa.nombre || 'Mesa sin nombre') : 'Sin mesa')}`;
        [$('pa-web')].forEach(a => {
            a.hidden = !config.web;
            if (config.web) a.href = config.web;
        });
        SE.app.enlaceVolver($('pa-volver'));
        renderAvisos();
        renderEstado();
        renderResultados();
        renderConfig();
        renderConsolidado();
        renderHistorial();
        renderRespaldo();
    }

    // ====================================================================
    // AVISOS
    // ====================================================================
    function aviso(tipo, icono, html) {
        return `<div class="aviso aviso-${tipo}"><i class="fas ${icono} mt-0.5"></i><div class="flex-1">${html}</div></div>`;
    }

    function renderAvisos() {
        const out = [];
        const mesa = estado.mesa;
        if (estado.mesaDanada) {
            out.push(aviso('error', 'fa-triangle-exclamation', `<p class="font-bold">Los datos de la mesa están dañados.</p>
                <p class="mt-1">No se registrarán votos hasta resolverlo. Restaura el último respaldo o empieza la mesa en blanco (los datos dañados se guardan aparte para revisarlos).</p>
                <div class="mt-3 flex flex-wrap gap-2"><button type="button" data-accion="restaurar" class="btn btn-secondary btn-sm">Restaurar respaldo</button>
                <button type="button" data-accion="reparar" class="btn btn-danger btn-sm">Empezar la mesa en blanco</button></div>`));
        } else if (mesa) {
            const integ = S.integridad(mesa);
            if (!integ.ok) {
                out.push(aviso('alerta', 'fa-scale-unbalanced', `<p class="font-bold">El conteo no coincide con el registro de votos.</p>
                    <p class="mt-1">El conteo suma ${integ.conteo} votos y el registro tiene ${integ.registro}. Los datos pudieron modificarse fuera del sistema: el acta de esta mesa saldrá como «no verificada».</p>`));
            }
            if (mesa.eleccion && mesa.eleccion !== config.id) {
                out.push(aviso('alerta', 'fa-code-compare', '<p class="font-bold">Esta mesa se creó con otra configuración.</p><p class="mt-1">Revisa que esta PC tenga la configuración correcta antes de abrir la mesa.</p>'));
            }
            if (mesa.migrados > 0) {
                out.push(aviso('info', 'fa-box-open', `<p>Esta mesa incluye <strong>${mesa.migrados} voto${mesa.migrados === 1 ? '' : 's'}</strong> registrados con la versión anterior del sistema (sin hora de registro).</p>`));
            }
            const ultimo = Number(localStorage.getItem(CLAVE_ULTIMO_RESPALDO)) || 0;
            if (mesa.estado === 'abierta' && S.totalVotos(mesa.votos) > 0 && Date.now() - ultimo > 60 * 60 * 1000) {
                out.push(aviso('alerta', 'fa-floppy-disk', `<p class="font-bold">Haz un respaldo.</p><p class="mt-1">Hay votos sin respaldar desde hace más de una hora.</p>
                    <button type="button" data-accion="respaldo" class="btn btn-secondary btn-sm mt-3"><i class="fas fa-download"></i>Descargar respaldo</button>`));
            }
        }
        if (estado.historialDanado) {
            out.push(aviso('alerta', 'fa-clock-rotate-left', '<p>El historial guardado está dañado y no se puede mostrar.</p>'));
        }
        $('pa-avisos').innerHTML = out.join('');
    }

    // ====================================================================
    // ESTADO DE LA MESA
    // ====================================================================
    const ESTADOS = {
        preparada: { texto: 'Preparada', color: '#64748b', desc: 'La mesa aún no se abre. Revisa la configuración y ábrela cuando empiece la votación.' },
        abierta: { texto: 'Abierta', color: '#16a34a', desc: 'Los alumnos pueden votar. Cuando ya no haya más votantes, pulsa «Cerrar mesa»: ahí aparecen los resultados y el acta para imprimir.' },
        cerrada: { texto: 'Cerrada', color: '#1d4ed8', desc: 'La votación terminó y los resultados están abajo. Imprime el «Acta de la mesa» (PDF) para que la firme el comité: esa es el acta oficial. El archivo .json que se descargó es una copia de respaldo; solo se usa si votaron varias PCs.' }
    };

    function renderEstado() {
        const mesa = estado.mesa;
        const acciones = $('pa-acciones');
        if (!mesa) {
            $('pa-estado').innerHTML = '<span class="punto" style="background:#dc2626"></span>Sin datos';
            $('pa-estado-desc').textContent = 'Resuelve el problema indicado arriba para continuar.';
            acciones.innerHTML = '';
            ['pa-votos', 'pa-apertura', 'pa-cierre', 'pa-ultimo'].forEach(id => { $(id).textContent = '—'; });
            return;
        }
        const e = ESTADOS[mesa.estado];
        $('pa-estado').innerHTML = `<span class="punto" style="background:${e.color}"></span>${e.texto}${mesa.bloqueada ? ' <span class="chip ml-2">Urna esperando la clave de mesa</span>' : ''}`;
        $('pa-estado-desc').textContent = e.desc;
        $('pa-votos').textContent = S.totalVotos(mesa.votos);
        $('pa-apertura').textContent = U.formatHora(mesa.apertura);
        $('pa-cierre').textContent = U.formatHora(mesa.cierre);
        $('pa-ultimo').textContent = U.formatHora(mesa.registro[mesa.registro.length - 1]);
        acciones.innerHTML = {
            preparada: '<button type="button" data-accion="abrir" class="btn btn-primary"><i class="fas fa-door-open"></i>Abrir mesa</button>',
            abierta: `<button type="button" data-accion="urna" class="btn btn-primary"><i class="fas fa-box-archive"></i>Ir a la urna</button>
                      <button type="button" data-accion="cerrar" class="btn btn-danger"><i class="fas fa-door-closed"></i>Cerrar mesa</button>`,
            cerrada: `<button type="button" data-accion="acta-pdf" class="btn btn-primary"><i class="fas fa-file-pdf"></i>Acta de la mesa</button>
                      <button type="button" data-accion="acta-json" class="btn btn-secondary"><i class="fas fa-file-export"></i>Exportar acta</button>
                      <button type="button" data-accion="archivar" class="btn btn-ghost"><i class="fas fa-rotate-right"></i>Nueva votación</button>`
        }[mesa.estado];
    }

    // ====================================================================
    // RESULTADOS (solo con la mesa cerrada)
    // ====================================================================
    function renderResultados() {
        const mesa = estado.mesa;
        const box = $('pa-resultados');
        if (!mesa || mesa.estado !== 'cerrada') {
            box.innerHTML = `<div class="text-center py-6">
                <span class="mx-auto h-14 w-14 rounded-full bg-slate-100 grid place-items-center text-xl text-slate-500"><i class="fas fa-eye-slash"></i></span>
                <p class="mt-3 font-semibold text-slate-800">Los resultados se muestran al cerrar la mesa</p>
                <p class="mt-1 text-sm text-slate-500 max-w-sm mx-auto">Así nadie conoce resultados parciales mientras se vota.</p></div>`;
            return;
        }
        const total = S.totalVotos(mesa.votos);
        const ops = S.opciones(config).map(o => ({ ...o, votos: Number(mesa.votos[o.id]) || 0 }));
        const listas = ops.filter(o => o.esLista).sort((a, b) => b.votos - a.votos);
        const otros = ops.filter(o => !o.esLista);
        const fila = (o, puesto) => {
            const p = total ? (o.votos / total * 100) : 0;
            return `<li>
                <div class="flex items-baseline justify-between gap-3">
                    <p class="font-semibold text-slate-900 min-w-0 truncate">${puesto ? `<span class="text-slate-400 mr-1">${puesto}.</span>` : ''}${U.esc(o.nombre)}</p>
                    <p class="text-sm whitespace-nowrap num"><strong>${U.votos(o.votos)}</strong><span class="ml-2 inline-block w-14 text-right text-[color:var(--tinta-3)]">${p.toFixed(1)}%</span></p>
                </div>
                <div class="barra mt-1.5"><span style="width:${p}%;background:${U.esc(o.color)}"></span></div></li>`;
        };
        box.innerHTML = `<ul class="space-y-4">${listas.map((o, i) => fila(o, i + 1)).join('')}</ul>
            <ul class="mt-5 pt-5 border-t border-slate-100 space-y-4">${otros.map(o => fila(o)).join('')}</ul>
            <p class="mt-5 text-xs text-slate-500">Porcentajes sobre ${U.votos(total)} emitidos. El acta en PDF muestra también los porcentajes sobre votos válidos.</p>`;
    }

    // ====================================================================
    // CONFIGURACIÓN
    // ====================================================================
    function renderConfig() {
        const fila = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
        $('pa-config').innerHTML = [
            fila('Elección', U.esc(config.titulo)),
            fila('Fecha', U.esc(U.formatFecha(config.fecha) || 'Sin fecha') + (config.periodo ? ` · ${U.esc(config.periodo)}` : '')),
            fila('Listas', config.listas.map(l => `<span class="inline-flex items-center gap-1.5 mr-3"><span class="h-2.5 w-2.5 rounded-full" style="background:${U.esc(l.color)}"></span>${U.esc(l.nombre)}</span>`).join('')),
            fila('Comité', `${U.esc(config.comite.presidente)}<br>${U.esc(config.comite.secretario)}<br>${U.esc(config.comite.vocal)}`),
            fila('Código de elección', `<span class="font-mono text-xs">${U.esc(config.id)}</span>`)
        ].join('');
    }

    // ====================================================================
    // CONSOLIDACIÓN DE MESAS
    // ====================================================================
    // Actas guardadas + el acta de esta PC (si está cerrada). Se vuelven a verificar cada vez.
    function actasConsolidadas() {
        const propias = [];
        const mesa = estado.mesa;
        if (mesa && mesa.estado === 'cerrada' && !estado.mesaDanada) {
            const r = S.revisarActa(config, S.crearActa(config, mesa));
            if (r.acta) propias.push({ ...r, propia: true });
        }
        const otras = S.leerConsolidado().map(a => S.revisarActa(config, a)).filter(r => r.acta && (!mesa || r.acta.mesa.id !== mesa.id));
        return propias.concat(otras);
    }

    function renderConsolidado() {
        const actas = actasConsolidadas();
        const validas = actas.filter(a => a.verificada);
        const total = validas.reduce((s, a) => s + a.acta.total, 0);
        // Dos mesas distintas con el mismo nombre: puede ser una PC que se unió dos veces (votos contados doble)
        const nombres = actas.map(a => a.acta.mesa.nombre.trim().toLowerCase());
        const repetido = nombre => nombres.filter(n => n === nombre.trim().toLowerCase()).length > 1;
        const hayRepetidos = actas.some(a => repetido(a.acta.mesa.nombre));
        $('pa-acta-general').disabled = validas.length === 0;
        if (!actas.length) {
            $('pa-consolidado').innerHTML = `<p class="text-sm text-slate-500 rounded-xl bg-slate-50 p-4">
                Aún no hay actas. Cierra esta mesa y agrega los archivos «acta-….json» que exportó cada PC.</p>`;
            return;
        }
        $('pa-consolidado').innerHTML = `
            <div class="overflow-x-auto">
            <table class="w-full text-sm">
                <thead><tr class="text-left text-xs font-bold text-[color:var(--tinta-3)] border-b border-[color:var(--linea)]">
                    <th class="py-2 pr-3">Mesa</th><th class="py-2 pr-3">Cierre</th><th class="py-2 pr-3 text-right">Votos</th><th class="py-2 pr-3">Verificación</th><th class="py-2"></th></tr></thead>
                <tbody>${actas.map(a => `
                    <tr class="border-b border-slate-100">
                        <td class="py-3 pr-3 font-semibold text-slate-900">${U.esc(a.acta.mesa.nombre)}${a.propia ? ' <span class="chip ml-1">esta PC</span>' : ''}${repetido(a.acta.mesa.nombre) ? ' <span class="chip ml-1" style="background:#fef3c7;color:#92400e">nombre repetido</span>' : ''}</td>
                        <td class="py-3 pr-3 text-slate-600">${U.esc(U.formatHora(a.acta.cierre))}</td>
                        <td class="py-3 pr-3 text-right font-bold">${a.acta.total}</td>
                        <td class="py-3 pr-3">${a.verificada
                            ? '<span class="text-green-700 font-semibold"><i class="fas fa-circle-check mr-1"></i>Verificada</span>'
                            : '<span class="text-red-700 font-semibold"><i class="fas fa-circle-xmark mr-1"></i>No verificada · no se suma</span>'}</td>
                        <td class="py-3 text-right">${a.propia ? '' : `<button type="button" data-quitar-acta="${U.esc(a.acta.mesa.id)}" class="btn btn-ghost btn-sm" aria-label="Quitar"><i class="fas fa-xmark"></i></button>`}</td>
                    </tr>`).join('')}
                </tbody>
            </table></div>
            ${hayRepetidos ? `<div class="mt-3">${aviso('alerta', 'fa-clone', '<p class="font-bold">Hay mesas distintas con el mismo nombre.</p><p class="mt-1">Si son de la misma PC (por ejemplo, se unió dos veces a la elección), sus votos se contarían dos veces: quita el acta que sobra.</p>')}</div>` : ''}
            <p class="mt-3 text-sm text-slate-700"><strong>${validas.length}</strong> mesa${validas.length === 1 ? '' : 's'} verificada${validas.length === 1 ? '' : 's'} · <strong>${U.votos(total)}</strong> en total.</p>`;
    }

    async function agregarActas(files) {
        const guardadas = S.leerConsolidado();
        const mensajes = [];
        let agregadas = 0;
        for (const file of files) {
            try {
                const data = await SE.ui.leerJSON(file);
                const r = S.revisarActa(config, data);
                if (r.error) throw new Error(r.error);
                if (estado.mesa && r.acta.mesa.id === estado.mesa.id) throw new Error('es el acta de esta misma PC');
                const i = guardadas.findIndex(a => a && a.mesa && a.mesa.id === r.acta.mesa.id);
                if (i !== -1) guardadas.splice(i, 1);
                guardadas.push(r.acta);
                agregadas++;
                if (!r.verificada) mensajes.push(`${r.acta.mesa.nombre}: no verificada`);
            } catch (error) {
                mensajes.push(`${file.name}: ${error.message}`);
            }
        }
        try {
            S.guardarConsolidado(guardadas);
        } catch (error) {
            SE.ui.toast(error.message, 'error');
            return;
        }
        refrescar();
        SE.ui.toast(`${agregadas} acta(s) agregada(s).${mensajes.length ? ' ' + mensajes.join(' · ') : ''}`, mensajes.length ? 'warn' : 'ok');
    }

    // ====================================================================
    // HISTORIAL
    // ====================================================================
    function diaDe(iso) {
        const d = new Date(iso);
        const pad = n => String(n).padStart(2, '0');
        return isNaN(d) ? 'sin-fecha' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    const etiquetaDia = key => (key === 'sin-fecha' ? 'Sin fecha' : U.formatFecha(key, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

    function registrosDelDia() {
        const dia = $('pa-dia').value;
        return dia ? estado.historial.filter(r => diaDe(r.date) === dia) : [];
    }

    function renderHistorial() {
        const select = $('pa-dia');
        const previo = select.value;
        const dias = [...new Set(estado.historial.map(r => diaDe(r.date)))];
        select.innerHTML = dias.length ? dias.map(d => `<option value="${d}">${U.esc(etiquetaDia(d))}</option>`).join('') : '<option value="">Sin votaciones archivadas</option>';
        select.disabled = !dias.length;
        if (dias.includes(previo)) select.value = previo;
        $('pa-imprimir-historial').disabled = !dias.length;
        renderRegistros();
    }

    function renderRegistros() {
        const registros = registrosDelDia();
        $('pa-historial').innerHTML = registros.length ? registros.map(r => {
            const ops = r.listas.length ? r.listas : S.resumenOpciones(S.opciones(config));
            return `<article class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p class="font-semibold text-slate-900">${U.esc(new Date(r.date).toLocaleString('es-PE'))}</p>
                <p class="text-xs text-slate-500 mt-0.5">Mesa: ${U.esc(r.pcName)} · ${U.votos(r.totalVotes)}</p>
                <p class="text-sm text-slate-700 mt-2">${ops.map(o => `${U.esc(o.siglas)}: <strong>${Number(r.votes[o.id]) || 0}</strong>`).join(' · ')}</p>
            </article>`;
        }).join('') : '<p class="text-sm text-slate-500">Cuando archives una votación («Nueva votación»), aparecerá aquí.</p>';
    }

    // ====================================================================
    // RESPALDO
    // ====================================================================
    function renderRespaldo() {
        const ultimo = Number(localStorage.getItem(CLAVE_ULTIMO_RESPALDO)) || 0;
        $('pa-ultimo-respaldo').textContent = ultimo ? `Último respaldo descargado: ${new Date(ultimo).toLocaleString('es-PE')}` : 'Aún no se ha descargado ningún respaldo en esta PC.';
    }

    function descargarRespaldo() {
        const fecha = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
        U.downloadJSON(S.crearRespaldo(), `respaldo-${U.slug(estado.mesa ? estado.mesa.nombre : 'mesa')}-${fecha}.json`);
        localStorage.setItem(CLAVE_ULTIMO_RESPALDO, String(Date.now()));
        renderAvisos();
        renderRespaldo();
        SE.ui.toast('Respaldo descargado. Cópialo a una USB.');
    }

    function exportarActa(mesa) {
        U.downloadJSON(S.crearActa(config, mesa), `acta-${U.slug(mesa.nombre || 'mesa')}-${U.slug(config.colegio)}.json`);
    }

    async function generarPdf(fn) {
        try {
            await fn();
        } catch (error) {
            SE.ui.toast(error.message || 'No se pudo crear el PDF.', 'error');
        }
    }

    // ====================================================================
    // ACCIONES
    // ====================================================================
    async function accion(nombre) {
        const mesa = estado.mesa;
        try {
            if (nombre === 'abrir') {
                const ok = await SE.ui.confirmar({
                    titulo: 'Abrir la mesa',
                    texto: 'Desde ahora los alumnos podrán votar en esta PC. Los resultados quedarán ocultos hasta cerrar la mesa y ya no podrás agregar ni quitar listas.',
                    boton: 'Abrir mesa', icono: 'fa-door-open'
                });
                if (!ok) return;
                S.abrirMesa();
                SE.app.irAUrna();
            } else if (nombre === 'urna') {
                SE.app.irAUrna();
            } else if (nombre === 'cerrar') {
                const ok = await SE.ui.confirmar({
                    titulo: 'Cerrar la mesa',
                    texto: `Se terminará la votación en esta PC con ${S.totalVotos(mesa.votos)} votos y aparecerán los resultados. No se podrá volver a abrir. Se descargará una copia del conteo (archivo .json) como respaldo.`,
                    boton: 'Cerrar mesa', palabra: 'CERRAR', peligro: true, icono: 'fa-door-closed'
                });
                if (!ok) return;
                const cerrada = S.cerrarMesa();
                exportarActa(cerrada);
                refrescar();
                SE.ui.toast('Mesa cerrada. Los resultados están en este panel: pulsa «Acta de la mesa» para el PDF que firma el comité.');
            } else if (nombre === 'acta-pdf') {
                await generarPdf(() => SE.acta.actaMesa(config, mesa));
            } else if (nombre === 'acta-json') {
                exportarActa(mesa);
                SE.ui.toast('Acta exportada. Llévala a la PC principal para consolidar.');
            } else if (nombre === 'archivar') {
                const ok = await SE.ui.confirmar({
                    titulo: 'Preparar una nueva votación',
                    texto: 'La votación cerrada se guardará en el historial, el conteo volverá a cero y se quitarán las actas agregadas para consolidar. Antes, asegúrate de haber descargado el acta de la mesa y el acta general.',
                    boton: 'Archivar y preparar', palabra: 'ARCHIVAR', peligro: true, icono: 'fa-box-archive'
                });
                if (!ok) return;
                S.archivarMesa(config);
                refrescar();
                SE.ui.toast('Votación archivada. La mesa está preparada para una nueva votación.');
            } else if (nombre === 'respaldo') {
                descargarRespaldo();
            } else if (nombre === 'restaurar') {
                $('pa-restaurar-archivo').click();
            } else if (nombre === 'reparar') {
                const ok = await SE.ui.confirmar({
                    titulo: 'Empezar la mesa en blanco',
                    texto: 'Los datos dañados se guardarán aparte y la mesa quedará preparada, sin votos. Hazlo solo si no tienes un respaldo.',
                    boton: 'Empezar en blanco', palabra: 'REPARAR', peligro: true, icono: 'fa-screwdriver-wrench'
                });
                if (!ok) return;
                S.repararMesa(config);
                refrescar();
                SE.ui.toast('Mesa reiniciada. Ponle nombre desde «Editar configuración».', 'warn');
            }
        } catch (error) {
            SE.ui.toast(error.message === 'MESA_DANADA' ? 'Los datos de la mesa están dañados.' : error.message, 'error');
            refrescar();
        }
    }

    function iniciar() {
        $('vista-panel').addEventListener('click', e => {
            const boton = e.target.closest('[data-accion]');
            if (boton) accion(boton.dataset.accion);
            const quitar = e.target.closest('[data-quitar-acta]');
            if (quitar) {
                S.guardarConsolidado(S.leerConsolidado().filter(a => !(a && a.mesa && a.mesa.id === quitar.dataset.quitarActa)));
                refrescar();
            }
        });
        $('pa-salir').addEventListener('click', () => SE.app.cerrarSesion());
        $('pa-editar').addEventListener('click', () => SE.asistente.editar(config, estado.mesa));
        $('pa-exportar-config').addEventListener('click', () => {
            U.downloadJSON(config, `configuracion-elecciones-${U.slug(config.colegio)}.json`);
            SE.ui.toast('Configuración exportada. Contiene el PIN cifrado: guárdala solo en la USB del comité.');
        });
        $('pa-agregar-actas').addEventListener('click', () => $('pa-actas-archivo').click());
        $('pa-actas-archivo').addEventListener('change', e => {
            const files = Array.from(e.target.files);
            e.target.value = '';
            if (files.length) agregarActas(files);
        });
        $('pa-acta-general').addEventListener('click', () => generarPdf(() => SE.acta.actaGeneral(config, actasConsolidadas())));
        $('pa-dia').addEventListener('change', renderRegistros);
        $('pa-imprimir-historial').addEventListener('click', () => {
            const registros = registrosDelDia();
            if (!registros.length) return SE.ui.toast('No hay votaciones archivadas ese día.', 'warn');
            generarPdf(() => SE.acta.historialDia(config, registros, etiquetaDia($('pa-dia').value), $('pa-dia').value));
        });
        $('pa-respaldo').addEventListener('click', descargarRespaldo);
        $('pa-restaurar').addEventListener('click', () => $('pa-restaurar-archivo').click());
        $('pa-restaurar-archivo').addEventListener('change', async e => {
            const file = e.target.files[0];
            e.target.value = '';
            if (!file) return;
            try {
                const data = await SE.ui.leerJSON(file);
                const ok = await SE.ui.confirmar({
                    titulo: 'Restaurar respaldo',
                    texto: 'Se reemplazarán la configuración, los votos y el historial de esta PC por los del respaldo.',
                    boton: 'Restaurar', palabra: 'RESTAURAR', peligro: true, icono: 'fa-clock-rotate-left'
                });
                if (!ok) return;
                S.restaurarRespaldo(data);
                SE.ui.toast('Respaldo restaurado.');
                SE.app.ruta();
            } catch (error) {
                SE.ui.toast(error.message, 'error');
            }
        });
        $('pa-restablecer').addEventListener('click', async () => {
            const ok = await SE.ui.confirmar({
                titulo: 'Restablecer el sistema',
                texto: 'Se borrarán de esta PC la configuración, los votos, el historial y las actas consolidadas. Descarga un respaldo antes.',
                boton: 'Borrar todo', palabra: 'BORRAR', peligro: true, icono: 'fa-trash-can'
            });
            if (!ok) return;
            S.restablecerTodo();
            SE.app.cerrarSesion(true);
            location.reload();
        });
    }

    SE.panel = { iniciar, mostrar, refrescar };
})();

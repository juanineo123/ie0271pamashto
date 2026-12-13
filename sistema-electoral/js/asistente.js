// asistente.js
// Portada de instalación y asistente de 7 pasos. También se usa para editar la configuración desde el panel.
// Modos: 'nuevo' (colegio nuevo), 'importado' (PC que se une a una elección), 'migracion' (datos de la
// versión anterior) y 'editar' (desde el panel, con el comité ya identificado).

(function () {
    'use strict';
    const SE = window.SE;
    const U = SE.util;
    const S = SE.store;
    const $ = id => document.getElementById(id);

    const PASOS = ['Colegio', 'Elección', 'Listas', 'Comité', 'Seguridad', 'Esta PC', 'Resumen'];
    const COLORES = ['#1f4fe0', '#991b1b', '#166534', '#6b21a8', '#0f766e', '#9a3412', '#334155', '#a16207'];
    const INSIGNIA_GENERICA = 'img/escudo.svg';

    let modo = 'nuevo';
    let paso = 1;
    let pasoMax = 1;
    let draft = null;
    let mesaNombre = '';
    let bloquearEstructura = false;
    let idsOriginales = '';

    // ====================================================================
    // BIENVENIDA
    // ====================================================================
    function mostrarBienvenida(estado) {
        SE.ui.aplicarTema('#1f4fe0');
        SE.ui.mostrarVista('asistente');
        if ($('as-bienvenida').hidden) SE.ui.entrar($('as-bienvenida'), 'aparecer');
        $('as-bienvenida').hidden = false;
        $('as-pasos').hidden = true;
        $('as-cancelar').hidden = true;
        SE.app.enlaceVolver($('as-volver'));
        $('as-modo').textContent = 'Instalación';

        const aviso = $('as-aviso');
        aviso.hidden = true;
        aviso.className = 'aviso mt-8 max-w-3xl mx-auto';
        if (estado.configDanada) {
            aviso.classList.add('aviso-error');
            aviso.innerHTML = `<i class="fas fa-triangle-exclamation mt-0.5"></i><div><p class="font-bold">La configuración guardada en esta PC está dañada.</p>
                <p class="mt-1">Restaura un respaldo o vuelve a importar la configuración. Los votos de esta mesa no se han modificado.</p></div>`;
            aviso.hidden = false;
        } else if (estado.borrador) {
            const b = estado.borrador;
            const migracion = b.origen === 'migracion';
            const votos = estado.mesa ? S.totalVotos(estado.mesa.votos) : 0;
            aviso.classList.add(migracion ? 'aviso-info' : 'aviso-alerta');
            aviso.innerHTML = `<i class="fas ${migracion ? 'fa-box-open' : 'fa-hourglass-half'} mt-0.5"></i><div class="flex-1">
                <p class="font-bold">${migracion ? 'Encontramos datos de la versión anterior del sistema' : 'Tienes una instalación sin terminar'}</p>
                <p class="mt-1">${migracion
                    ? `Se conservan <strong>${votos} voto${votos === 1 ? '' : 's'}</strong> y <strong>${estado.historial.length} votación(es) archivada(s)</strong>. Revisa los datos y crea el PIN del comité y la clave de mesa (la clave anterior ya no se usa).`
                    : `Colegio: <strong>${U.esc(b.config.colegio || 'sin nombre')}</strong>.`}</p>
                <div class="mt-3 flex flex-wrap gap-2">
                    <button type="button" id="as-continuar" class="btn btn-primary btn-sm">${migracion ? 'Revisar y continuar' : 'Continuar donde me quedé'}<i class="fas fa-arrow-right"></i></button>
                    ${migracion ? '' : '<button type="button" id="as-descartar" class="btn btn-ghost btn-sm">Descartar</button>'}
                </div></div>`;
            aviso.hidden = false;
            $('as-continuar').addEventListener('click', () => iniciarPasos(b.origen, b.config, { paso: b.paso, mesaNombre: b.mesaNombre }));
            const descartar = $('as-descartar');
            if (descartar) descartar.addEventListener('click', () => { S.borrarBorrador(); SE.app.ruta(); });
        }
    }

    async function importarConfiguracion(file) {
        try {
            const config = S.importarConfig(await SE.ui.leerJSON(file));
            if (!config) throw new Error('Ese archivo no es una configuración válida del sistema electoral.');
            iniciarPasos('importado', config, { paso: 6, mesaNombre: '' });
            SE.ui.toast(`Configuración de «${config.colegio}» cargada. Ponle nombre a esta mesa.`);
        } catch (error) {
            SE.ui.toast(error.message, 'error');
        }
    }

    async function restaurarRespaldo(file) {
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
    }

    // ====================================================================
    // PASOS
    // ====================================================================
    function iniciarPasos(nuevoModo, config, opciones = {}) {
        modo = nuevoModo;
        draft = U.clone(config || S.configVacia());
        mesaNombre = opciones.mesaNombre || '';
        const estado = S.leer();
        const mesa = estado.mesa;
        bloquearEstructura = !!mesa && (mesa.estado !== 'preparada' || S.totalVotos(mesa.votos) > 0);
        idsOriginales = idsDe(draft.listas);
        paso = Math.min(7, Math.max(1, opciones.paso || 1));
        pasoMax = modo === 'nuevo' ? paso : 7;

        SE.ui.mostrarVista('asistente');
        SE.ui.aplicarTema(draft.color);
        $('as-bienvenida').hidden = true;
        if ($('as-pasos').hidden) SE.ui.entrar($('as-pasos'), 'aparecer');
        $('as-pasos').hidden = false;
        $('as-cancelar').hidden = false;
        $('as-volver').hidden = true;
        $('as-cancelar').innerHTML = modo === 'editar' ? '<i class="fas fa-xmark"></i>Cancelar' : '<i class="fas fa-arrow-left"></i>Volver al inicio';
        $('as-modo').textContent = { nuevo: 'Instalación · colegio nuevo', importado: 'Instalación · unir esta PC', migracion: 'Actualización desde la versión anterior', editar: 'Editar configuración' }[modo];
        ['as-pin', 'as-pin2', 'as-clave', 'as-clave2'].forEach(id => { $(id).value = ''; });
        llenarCampos();
        mostrarPaso(paso);
    }

    const idsDe = listas => listas.map(l => l.id).sort((a, b) => a - b).join(',');
    const tieneSecretos = () => !!(draft.seguridad && draft.seguridad.pin && draft.seguridad.clave);

    function llenarCampos() {
        $('as-colegio').value = draft.colegio;
        $('as-titulo').value = draft.titulo;
        $('as-fecha').value = draft.fecha;
        $('as-periodo').value = draft.periodo;
        $('as-web').value = draft.web;
        $('as-presidente').value = draft.comite.presidente;
        $('as-secretario').value = draft.comite.secretario;
        $('as-vocal').value = draft.comite.vocal;
        $('as-mesa').value = mesaNombre;
        $('as-insignia-preview').src = draft.insignia || INSIGNIA_GENERICA;
        renderColores();
        renderListas();
        renderPreview();
    }

    // Copia lo escrito al borrador (sin validar)
    function leerCampos() {
        draft.colegio = $('as-colegio').value;
        draft.titulo = $('as-titulo').value;
        draft.fecha = $('as-fecha').value;
        draft.periodo = $('as-periodo').value;
        draft.web = $('as-web').value;
        draft.asistenciaOnpe = true; // la ONPE brinda asistencia técnica: siempre
        draft.comite = { presidente: $('as-presidente').value, secretario: $('as-secretario').value, vocal: $('as-vocal').value };
        mesaNombre = $('as-mesa').value;
        document.querySelectorAll('#as-listas .lista-card').forEach(card => {
            const lista = draft.listas[Number(card.dataset.index)];
            if (!lista) return;
            card.querySelectorAll('[data-campo]').forEach(input => {
                const key = input.dataset.campo;
                lista[key] = key === 'integrantes' || key === 'propuestas' ? input.value.split(/\r?\n/) : input.value;
            });
        });
    }

    function renderStepper() {
        $('as-stepper').innerHTML = PASOS.map((nombre, i) => {
            const n = i + 1;
            const cls = n === paso ? 'is-active' : (n <= pasoMax ? 'is-done' : '');
            return `<li class="${cls}"><button type="button" data-ir="${n}" ${n > pasoMax ? 'disabled' : ''} ${n === paso ? 'aria-current="step"' : ''}>
                <span>Paso ${n}</span>${nombre}</button></li>`;
        }).join('');
    }

    function mostrarPaso(n) {
        paso = n;
        pasoMax = Math.max(pasoMax, n);
        document.querySelectorAll('.as-paso').forEach(el => {
            const visible = Number(el.dataset.paso) === n;
            if (visible && el.hidden) SE.ui.entrar(el);
            el.hidden = !visible;
        });
        renderStepper();
        setError('');
        $('as-atras').hidden = n === 1;
        const ultimo = n === 7;
        $('as-siguiente').innerHTML = ultimo
            ? (modo === 'editar' ? '<i class="fas fa-check"></i>Guardar cambios' : '<i class="fas fa-check"></i>Finalizar y abrir el panel')
            : 'Continuar<i class="fas fa-arrow-right"></i>';
        $('as-seguridad-mantener').hidden = !tieneSecretos();
        if (n === 3) renderListas();
        if (n === 7) renderResumen();
        guardarAvance();
        const primero = document.querySelector(`.as-paso[data-paso="${n}"] input:not([type=checkbox]):not([type=file]), .as-paso[data-paso="${n}"] textarea`);
        // Foco inmediato: con un retraso, lo que el usuario ya empezó a escribir podía caer en otro campo
        if (primero) primero.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function guardarAvance() {
        if (modo === 'editar' || !draft) return;
        try {
            S.guardarBorrador({ config: draft, paso, origen: modo, mesaNombre });
        } catch (error) { /* sin espacio: el avance solo se pierde al recargar */ }
    }

    function setError(mensaje) {
        $('as-error').textContent = mensaje || '';
    }

    // Devuelve el mensaje de error del paso (y marca el campo), o null
    function validarPaso(n) {
        document.querySelectorAll(`.as-paso[data-paso="${n}"] .is-invalid`).forEach(el => el.classList.remove('is-invalid'));
        const falla = (mensaje, el) => { if (el) SE.ui.marcarError(el, true); return { mensaje, el }; };
        const t = v => String(v || '').replace(/\s+/g, ' ').trim();

        if (n === 1 && t(draft.colegio).length < 3) return falla('Escribe el nombre del colegio.', $('as-colegio'));
        if (n === 2 && t(draft.titulo).length < 3) return falla('Escribe el título de la elección.', $('as-titulo'));
        if (n === 2 && t(draft.web) && !U.safeLink(draft.web)) return falla('El sitio web debe empezar con https:// o ser una página .html.', $('as-web'));
        if (n === 3) {
            if (!draft.listas.length) return falla('Agrega al menos una lista.');
            const vacia = draft.listas.findIndex(l => !t(l.nombre));
            if (vacia !== -1) return falla(`Escribe el nombre de la lista ${vacia + 1}.`, document.querySelector(`#as-listas .lista-card[data-index="${vacia}"] [data-campo="nombre"]`));
            const nombres = draft.listas.map(l => t(l.nombre).toLowerCase());
            const repetida = nombres.findIndex((nombre, i) => nombres.indexOf(nombre) !== i);
            if (repetida !== -1) return falla(`Hay dos listas llamadas «${t(draft.listas[repetida].nombre)}».`, document.querySelector(`#as-listas .lista-card[data-index="${repetida}"] [data-campo="nombre"]`));
            if (bloquearEstructura && idsDe(draft.listas) !== idsOriginales) return falla('Con la mesa abierta o con votos no se pueden agregar ni quitar listas.');
        }
        if (n === 4) {
            for (const id of ['as-presidente', 'as-secretario', 'as-vocal']) {
                if (t($(id).value).length < 3) return falla('Escribe el nombre completo de los tres integrantes del comité.', $(id));
            }
        }
        if (n === 5) {
            const pin = $('as-pin').value, pin2 = $('as-pin2').value, clave = $('as-clave').value, clave2 = $('as-clave2').value;
            const opcional = tieneSecretos();
            if (!opcional || pin || pin2) {
                if (!/^\d{4,8}$/.test(pin)) return falla('El PIN del comité debe tener de 4 a 8 números.', $('as-pin'));
                if (pin !== pin2) return falla('Los dos PIN no coinciden.', $('as-pin2'));
            }
            if (!opcional || clave || clave2) {
                if (clave.trim().length < 3 || clave !== clave.trim()) return falla('La clave de mesa debe tener de 3 a 10 caracteres, sin espacios al inicio o al final.', $('as-clave'));
                if (clave !== clave2) return falla('Las dos claves de mesa no coinciden.', $('as-clave2'));
            }
            if (pin && clave && pin === clave) return falla('El PIN del comité y la clave de mesa deben ser distintos.', $('as-clave'));
            // Si solo se cambia uno, se compara con el que ya está guardado (cifrado)
            const seg = draft.seguridad || {};
            if (seg.sal && clave && !pin && S.hashSecreto(clave, seg.sal) === seg.pin) return falla('La clave de mesa no puede ser igual al PIN del comité.', $('as-clave'));
            if (seg.sal && pin && !clave && S.hashSecreto(pin, seg.sal) === seg.clave) return falla('El PIN del comité no puede ser igual a la clave de mesa.', $('as-pin'));
            if (/^(\d)\1+$/.test(pin) || ['1234', '12345', '123456', '0123', '4321'].includes(pin)) return falla('Ese PIN es muy fácil de adivinar. Elige otro.', $('as-pin'));
        }
        if (n === 6 && !t(mesaNombre)) return falla('Escribe el nombre de esta mesa.', $('as-mesa'));
        return null;
    }

    function siguiente() {
        leerCampos();
        const problema = validarPaso(paso);
        if (problema) {
            setError(problema.mensaje);
            if (problema.el) problema.el.focus();
            return;
        }
        if (paso < 7) mostrarPaso(paso + 1);
        else finalizar();
    }

    function finalizar() {
        leerCampos();
        for (let n = 1; n <= 6; n++) {
            const problema = validarPaso(n);
            if (problema) {
                mostrarPaso(n);
                setError(problema.mensaje);
                return;
            }
        }
        const config = U.clone(draft);
        config.seguridad = { ...config.seguridad };
        if (!config.seguridad.sal) config.seguridad.sal = U.randomHex(16);
        const pin = $('as-pin').value, clave = $('as-clave').value;
        if (pin) config.seguridad.pin = S.hashSecreto(pin, config.seguridad.sal);
        if (clave) config.seguridad.clave = S.hashSecreto(clave, config.seguridad.sal);

        let guardada;
        try {
            guardada = S.guardarConfig(config);
            const estado = S.leer();
            const nombre = U.text(mesaNombre, 40);
            if (estado.mesa) S.cambiarMesa(m => { m.nombre = nombre; m.eleccion = guardada.id; });
            else if (!estado.mesaDanada) S.crearMesa(guardada, nombre);
        } catch (error) {
            setError(error.message === 'MESA_DANADA' ? 'Se guardó la configuración, pero los datos de la mesa están dañados. Revísalos en el panel.' : error.message);
            if (error.message !== 'MESA_DANADA') return;
        }
        ['as-pin', 'as-pin2', 'as-clave', 'as-clave2'].forEach(id => { $(id).value = ''; });
        const eraEdicion = modo === 'editar';
        S.borrarBorrador();
        draft = null;
        SE.app.alTerminarAsistente(eraEdicion);
    }

    // ====================================================================
    // COLORES E INSIGNIA
    // ====================================================================
    function renderColores() {
        const actual = draft.color;
        const personalizado = !COLORES.includes(actual);
        $('as-colores').innerHTML = COLORES.map(c => `
            <button type="button" data-color="${c}" aria-label="Color ${c}" aria-pressed="${c === actual}"
                    class="h-9 w-9 rounded-full border-2 ${c === actual ? 'border-slate-900 ring-2 ring-offset-2 ring-slate-400' : 'border-white shadow'}"
                    style="background:${c}"></button>`).join('') + `
            <label class="h-9 px-3 rounded-full border ${personalizado ? 'border-slate-900' : 'border-slate-300'} inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <input type="color" id="as-color-libre" value="${U.esc(actual)}" class="h-5 w-5 cursor-pointer">Otro
            </label>`;
    }

    function cambiarColor(color) {
        draft.color = U.hexColor(color, draft.color);
        SE.ui.aplicarTema(draft.color);
        renderColores();
        renderPreview();
    }

    // ====================================================================
    // LISTAS
    // ====================================================================
    function renderListas() {
        const listas = draft.listas;
        $('as-listas-bloqueo').hidden = !bloquearEstructura;
        $('as-listas-bloqueo').innerHTML = '<i class="fas fa-lock mt-0.5"></i><span>La mesa ya está abierta o tiene votos: puedes corregir textos, logos y colores, pero no agregar ni quitar listas.</span>';
        $('as-listas').innerHTML = listas.map((l, i) => `
            <div class="lista-card" data-index="${i}" style="--lista-color:${U.esc(l.color)}">
                <div class="flex items-center justify-between gap-3">
                    <p class="font-bold text-slate-900">Lista ${i + 1}</p>
                    ${bloquearEstructura ? '' : `<button type="button" data-accion="quitar" class="btn btn-ghost-danger btn-sm" ${listas.length === 1 ? 'disabled' : ''}><i class="fas fa-trash-can"></i>Quitar</button>`}
                </div>
                <div class="mt-4 grid gap-4 sm:grid-cols-[auto,1fr]">
                    <div class="flex sm:flex-col items-center gap-3">
                        <img src="${U.esc(S.logoDe(l))}" alt="Logo de la lista ${i + 1}" class="h-24 w-24 rounded-xl object-cover border border-slate-200">
                        <label class="btn btn-secondary btn-sm cursor-pointer"><i class="fas fa-upload"></i>Logo
                            <input type="file" accept="image/*" data-accion="logo" class="sr-only">
                        </label>
                    </div>
                    <div class="grid gap-3 sm:grid-cols-2">
                        <label class="block"><span class="label">Nombre de la lista *</span>
                            <input data-campo="nombre" class="input" maxlength="60" value="${U.esc(l.nombre)}" placeholder="Ej.: Unidos por el cambio"></label>
                        <label class="block"><span class="label">Etiqueta en la cédula</span>
                            <input data-campo="etiqueta" class="input" maxlength="20" value="${U.esc(l.etiqueta)}" placeholder="LISTA ${i + 1}"></label>
                        <label class="block"><span class="label">Lema (opcional)</span>
                            <input data-campo="lema" class="input" maxlength="80" value="${U.esc(l.lema)}" placeholder="Frase corta de la lista"></label>
                        <label class="block"><span class="label">Color</span>
                            <input data-campo="color" type="color" value="${U.esc(l.color)}" class="block h-[42px] w-full rounded-lg border border-slate-300 cursor-pointer"></label>
                        <label class="block sm:col-span-2"><span class="label">Candidatos(as) <span class="font-normal text-slate-500">— uno por línea</span></span>
                            <textarea data-campo="integrantes" rows="3" class="input" placeholder="Presidente(a): Nombres y apellidos&#10;Teniente alcalde: Nombres y apellidos">${U.esc(l.integrantes.join('\n'))}</textarea></label>
                        <label class="block sm:col-span-2"><span class="label">Propuestas <span class="font-normal text-slate-500">— una por línea</span></span>
                            <textarea data-campo="propuestas" rows="3" class="input" placeholder="Mejorar el área de deportes&#10;Organizar ferias de ciencia">${U.esc(l.propuestas.join('\n'))}</textarea></label>
                    </div>
                </div>
            </div>`).join('');
        $('as-listas-cuenta').textContent = `${listas.length} de ${S.MAX_LISTAS} listas`;
        $('as-agregar-lista').hidden = bloquearEstructura;
        $('as-agregar-lista').disabled = listas.length >= S.MAX_LISTAS;
    }

    // ====================================================================
    // VISTA PREVIA Y RESUMEN
    // ====================================================================
    let previewPendiente = false;
    function renderPreview() {
        if (previewPendiente) return;
        previewPendiente = true;
        requestAnimationFrame(() => {
            previewPendiente = false;
            if (!draft) return;
            const t = v => U.text(v, 80);
            // Sin nombre, el logo provisional usa la etiqueta (p. ej. «L1») en vez de «Nombre de la lista»
            const ops = draft.listas.map(l => ({ ...l, logo: S.logoDe({ ...l, nombre: t(l.nombre) || t(l.etiqueta) }), nombre: t(l.nombre) || 'Nombre de la lista', etiqueta: t(l.etiqueta) }))
                .concat(S.ESPECIALES);
            $('as-preview').innerHTML = `
                <div class="bg-brand px-4 py-3 flex items-center gap-3">
                    <img src="${U.esc(draft.insignia || INSIGNIA_GENERICA)}" alt="" class="h-10 w-10 rounded-lg bg-white object-contain p-0.5">
                    <div class="min-w-0">
                        <p class="text-[11px] opacity-90 truncate">${U.esc(t(draft.colegio) || 'Nombre del colegio')}</p>
                        <p class="text-sm font-bold leading-tight truncate">${U.esc(t(draft.titulo) || 'Título de la elección')}</p>
                    </div>
                </div>
                <div class="px-3 pt-3 flex items-center justify-between gap-2">
                    <p class="text-sm font-extrabold">Cédula de sufragio</p>
                    <img src="img/onpe.jpg" alt="ONPE" class="h-6">
                </div>
                <div class="p-3 grid grid-cols-2 gap-2">
                    ${ops.map(o => `
                        <div class="rounded-lg border border-[color:var(--linea)] bg-white p-2 text-center">
                            <img src="${U.esc(S.logoDe(o))}" alt="" class="h-12 w-12 mx-auto rounded-md object-cover">
                            <p class="mt-1 text-[11px] font-extrabold leading-tight break-words" style="color:${U.esc(U.legibleOnWhiteText(o.color))}">${U.esc(o.nombre)}</p>
                            <p class="text-[10px] text-[color:var(--tinta-3)]">${U.esc(o.etiqueta)}</p>
                            <span class="mt-1.5 mx-auto block h-5 w-5 rounded-[3px] border-2 border-[color:var(--tinta)]"></span>
                        </div>`).join('')}
                </div>`;
        });
    }

    function renderResumen() {
        const t = v => U.esc(U.text(v, 200) || '—');
        const fila = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
        const listas = draft.listas.map(l => `<span class="inline-flex items-center gap-1.5 mr-3"><span class="h-2.5 w-2.5 rounded-full" style="background:${U.esc(l.color)}"></span>${t(l.nombre)}</span>`).join('');
        const nuevoPin = !!$('as-pin').value, nuevaClave = !!$('as-clave').value;
        $('as-resumen').innerHTML = [
            fila('Colegio', `<span class="inline-flex items-center gap-2"><img src="${U.esc(draft.insignia || INSIGNIA_GENERICA)}" alt="" class="h-7 w-7 object-contain">${t(draft.colegio)}</span>`),
            fila('Elección', t(draft.titulo)),
            fila('Fecha y periodo', `${U.esc(U.formatFecha(draft.fecha) || 'Sin fecha')} · ${t(draft.periodo)}`),
            fila('Listas', listas),
            fila('Otras opciones', 'Voto en blanco · Voto viciado'),
            fila('Comité electoral', `${t(draft.comite.presidente)}<br>${t(draft.comite.secretario)}<br>${t(draft.comite.vocal)}`),
            fila('PIN del comité', nuevoPin ? 'Nuevo PIN' : (tieneSecretos() ? 'Se mantiene' : '—')),
            fila('Clave de mesa', nuevaClave ? 'Nueva clave' : (tieneSecretos() ? 'Se mantiene' : '—')),
            fila('Asistencia de la ONPE', 'Con asistencia técnica de la ONPE (en la cédula y en todas las actas)'),
            fila('Esta PC', t(mesaNombre))
        ].join('');
    }

    // ====================================================================
    // EVENTOS
    // ====================================================================
    function iniciar() {
        $('as-nuevo').addEventListener('click', () => {
            const estado = S.leer();
            if (estado.borrador && estado.borrador.origen === 'migracion') {
                iniciarPasos('migracion', estado.borrador.config, { paso: 1, mesaNombre: estado.borrador.mesaNombre });
                return;
            }
            iniciarPasos('nuevo', null, { paso: 1 });
        });
        $('as-importar').addEventListener('click', () => $('as-importar-archivo').click());
        $('as-importar-archivo').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importarConfiguracion(f); });
        $('as-restaurar').addEventListener('click', () => $('as-restaurar-archivo').click());
        $('as-restaurar-archivo').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) restaurarRespaldo(f); });

        $('as-form').addEventListener('submit', e => { e.preventDefault(); siguiente(); });
        $('as-atras').addEventListener('click', () => { leerCampos(); if (paso > 1) mostrarPaso(paso - 1); });
        $('as-stepper').addEventListener('click', e => {
            const boton = e.target.closest('[data-ir]');
            if (!boton || boton.disabled) return;
            leerCampos();
            mostrarPaso(Number(boton.dataset.ir));
        });
        $('as-cancelar').addEventListener('click', () => {
            if (modo === 'editar') {
                draft = null;
                SE.app.alTerminarAsistente(true, true);
            } else {
                leerCampos();
                guardarAvance();
                draft = null;
                SE.app.ruta();
            }
        });

        $('as-form').addEventListener('input', e => {
            SE.ui.marcarError(e.target, false);
            setError('');
            if (!draft) return;
            leerCampos();
            renderPreview();
            const card = e.target.closest('.lista-card');
            if (card && e.target.dataset.campo === 'color') card.style.setProperty('--lista-color', e.target.value);
        });

        $('as-colores').addEventListener('click', e => {
            const boton = e.target.closest('[data-color]');
            if (boton) cambiarColor(boton.dataset.color);
        });
        $('as-colores').addEventListener('change', e => {
            if (e.target.id === 'as-color-libre') cambiarColor(e.target.value);
        });

        $('as-insignia-archivo').addEventListener('change', async e => {
            const file = e.target.files[0];
            e.target.value = '';
            try {
                draft.insignia = await U.readImage(file, 320);
                $('as-insignia-preview').src = draft.insignia;
                renderPreview();
            } catch (error) {
                setError(error.message);
            }
        });
        $('as-insignia-quitar').addEventListener('click', () => {
            draft.insignia = '';
            $('as-insignia-preview').src = INSIGNIA_GENERICA;
            renderPreview();
        });

        $('as-agregar-lista').addEventListener('click', () => {
            leerCampos();
            if (bloquearEstructura || draft.listas.length >= S.MAX_LISTAS) return;
            draft.listas.push(S.nuevaLista(draft.listas, draft.listas.length));
            renderListas();
            renderPreview();
            const input = document.querySelector(`#as-listas .lista-card[data-index="${draft.listas.length - 1}"] [data-campo="nombre"]`);
            if (input) {
                input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                input.focus({ preventScroll: true });
            }
        });

        $('as-listas').addEventListener('click', e => {
            const boton = e.target.closest('[data-accion="quitar"]');
            if (!boton || boton.disabled || bloquearEstructura) return;
            leerCampos();
            draft.listas.splice(Number(boton.closest('.lista-card').dataset.index), 1);
            renderListas();
            renderPreview();
        });

        $('as-listas').addEventListener('change', async e => {
            if (e.target.dataset.accion !== 'logo') return;
            const card = e.target.closest('.lista-card');
            const file = e.target.files[0];
            e.target.value = '';
            try {
                const logo = await U.readImage(file, 400);
                leerCampos();
                draft.listas[Number(card.dataset.index)].logo = logo;
                renderListas();
                renderPreview();
            } catch (error) {
                setError(error.message);
            }
        });
    }

    SE.asistente = {
        iniciar,
        mostrarBienvenida,
        editar(config, mesa) {
            iniciarPasos('editar', config, { paso: 1, mesaNombre: mesa ? mesa.nombre : '' });
        }
    };
})();

// urna.js
// Modo urna: lo único que ve el alumno. Cédula, propuestas, confirmación y bloqueo después de cada voto.
// El bloqueo se guarda con el voto, así que recargar la página (F5) no lo quita.

(function () {
    'use strict';
    const SE = window.SE;
    const U = SE.util;
    const S = SE.store;
    const $ = id => document.getElementById(id);

    let config = null;
    let seleccion = null;

    function mostrar(estado) {
        config = estado.config;
        const mesa = estado.mesa;
        SE.ui.mostrarVista('urna');
        SE.ui.aplicarTema(config.color);
        $('ur-insignia').src = config.insignia || 'img/escudo.svg';
        $('ur-colegio').textContent = config.colegio;
        $('ur-titulo').textContent = config.titulo;
        $('ur-mesa').textContent = mesa.nombre;
        document.title = `${config.titulo} · ${config.colegio}`;
        renderOpciones();
        renderTarjetas();
        cambiarPestana('votar');
        // La selección se reinició: el diálogo «¿Confirmas tu voto?» ya no tendría a qué votar
        if (SE.ui.capaAbierta('capa-voto')) SE.ui.cerrarCapa('capa-voto');

        const cerrada = mesa.estado !== 'abierta' && !mesa.bloqueada;
        if (cerrada && $('ur-cerrada').hidden) SE.ui.entrar($('ur-cerrada'), 'aparecer');
        $('ur-cerrada').hidden = !cerrada;
        if (cerrada) {
            $('ur-cerrada-titulo').textContent = mesa.estado === 'cerrada' ? 'La votación terminó' : 'La mesa aún no se abre';
            $('ur-cerrada-texto').textContent = mesa.estado === 'cerrada' ? 'Gracias por participar. El comité electoral dará a conocer los resultados.' : 'Espera a que el comité electoral abra la mesa.';
        }
        if (mesa.bloqueada) mostrarBloqueo();
        else if (SE.ui.capaAbierta('capa-bloqueo')) SE.ui.cerrarCapa('capa-bloqueo');
    }

    function renderOpciones() {
        seleccion = null;
        $('ur-confirmar').disabled = true;
        // Cada opción termina en el recuadro de la cédula; al elegirla se dibuja el aspa (dos trazos).
        // Las listas van arriba; el voto en blanco y el viciado, aparte y más discretos, como en la cédula oficial.
        const marca = '<span class="marca" aria-hidden="true"><svg viewBox="0 0 40 40"><path pathLength="1" d="M8 9 Q20 19 32 32"/><path pathLength="1" d="M32 8 Q19 21 9 32"/></svg></span>';
        const boton = o => {
            const [r, g, b] = U.hexToRgb(o.color);
            return `
            <button type="button" class="opcion-voto${o.esLista ? '' : ' opcion-otra'}" role="radio" aria-checked="false" data-id="${o.id}"
                    style="--opcion-color:${U.esc(o.color)};--opcion-ring:rgba(${r},${g},${b},.22)">
                <img src="${U.esc(S.logoDe(o))}" alt="">
                <span class="textos">
                    <span class="nombre" style="color:${U.esc(U.legibleOnWhiteText(o.color))}">${U.esc(o.nombre)}</span>
                    ${o.lema && o.lema !== o.nombre ? `<span class="lema line-clamp-2">${U.esc(o.lema)}</span>` : ''}
                    ${o.esLista ? `<span class="etiqueta">${U.esc(o.etiqueta)}</span>` : ''}
                </span>
                ${marca}
            </button>`;
        };
        const ops = S.opciones(config);
        $('ur-opciones').innerHTML = `
            <div class="cedula-listas escalonar">${ops.filter(o => o.esLista).map(boton).join('')}</div>
            <div class="otros-votos mt-5 pt-5"><div class="cedula-otros escalonar">${ops.filter(o => !o.esLista).map(boton).join('')}</div></div>`;
    }

    function renderTarjetas() {
        $('ur-tarjetas').innerHTML = S.opciones(config).filter(o => o.esLista).map(o => `
            <article class="card overflow-hidden">
                <div class="h-2" style="background:${U.esc(o.color)}"></div>
                <div class="p-6">
                    <div class="flex items-center gap-4">
                        <img src="${U.esc(S.logoDe(o))}" alt="" class="h-20 w-20 rounded-full object-cover border-4 flex-shrink-0" style="border-color:${U.esc(o.color)}">
                        <div class="min-w-0">
                            <h3 class="text-lg font-extrabold break-words" style="color:${U.esc(o.color)}">${U.esc(o.nombre)}</h3>
                            ${o.lema && o.lema !== o.nombre ? `<p class="text-sm text-slate-500">${U.esc(o.lema)}</p>` : ''}
                            <p class="mt-1 text-sm font-bold text-slate-700">${U.esc(o.etiqueta)}</p>
                        </div>
                    </div>
                    ${o.integrantes.length ? `<h4 class="mt-5 text-sm font-bold text-slate-900">Candidatos</h4>
                        <ul class="mt-2 space-y-1 text-sm text-slate-700">${o.integrantes.map(n => `<li class="flex gap-2"><i class="fas fa-user mt-1 text-xs" style="color:${U.esc(o.color)}"></i><span>${U.esc(n)}</span></li>`).join('')}</ul>` : ''}
                    ${o.propuestas.length ? `<h4 class="mt-5 text-sm font-bold text-slate-900">Propuestas</h4>
                        <ul class="mt-2 space-y-2 text-sm text-slate-700">${o.propuestas.map(p => `<li class="flex gap-2"><i class="fas fa-circle-check mt-1 text-green-600"></i><span>${U.esc(p)}</span></li>`).join('')}</ul>` : ''}
                    ${!o.integrantes.length && !o.propuestas.length ? '<p class="mt-5 text-sm text-slate-500">Esta lista no registró candidatos ni propuestas.</p>' : ''}
                </div>
            </article>`).join('');
    }

    function cambiarPestana(cual) {
        const votar = cual === 'votar';
        const nuevo = $(votar ? 'ur-panel-votar' : 'ur-panel-candidatos');
        if (nuevo.hidden) SE.ui.entrar(nuevo);
        $('ur-panel-votar').hidden = !votar;
        $('ur-panel-candidatos').hidden = votar;
        $('ur-tab-votar').classList.toggle('is-active', votar);
        $('ur-tab-candidatos').classList.toggle('is-active', !votar);
        $('ur-tab-votar').setAttribute('aria-selected', String(votar));
        $('ur-tab-candidatos').setAttribute('aria-selected', String(!votar));
    }

    function seleccionar(id) {
        seleccion = id;
        document.querySelectorAll('#ur-opciones .opcion-voto').forEach(el => {
            const activo = Number(el.dataset.id) === id;
            el.classList.toggle('is-selected', activo);
            el.setAttribute('aria-checked', String(activo));
        });
        $('ur-confirmar').disabled = seleccion === null;
    }

    function pedirConfirmacion() {
        const opcion = S.opciones(config).find(o => o.id === seleccion);
        if (!opcion) return;
        $('cv-opcion').innerHTML = `
            <div class="rounded-xl border-2 p-4 flex items-center gap-4 text-left" style="border-color:${U.esc(opcion.color)}">
                <img src="${U.esc(S.logoDe(opcion))}" alt="" class="h-16 w-16 rounded-lg object-cover flex-shrink-0">
                <div class="min-w-0">
                    <p class="text-lg font-extrabold break-words" style="color:${U.esc(U.legibleOnWhiteText(opcion.color))}">${U.esc(opcion.nombre)}</p>
                    <p class="text-sm font-bold text-[color:var(--tinta-2)]">${U.esc(opcion.etiqueta)}</p>
                </div>
            </div>`;
        SE.ui.abrirCapa('capa-voto', 'cv-confirmar');
    }

    function votar() {
        if (seleccion === null) return;
        try {
            S.emitirVoto(config, seleccion);
        } catch (error) {
            SE.ui.cerrarCapa('capa-voto');
            if (error.message === 'URNA_BLOQUEADA') mostrarBloqueo();
            else SE.ui.toast('No se pudo registrar el voto. Llama al comité electoral.', 'error');
            SE.app.ruta();
            return;
        }
        SE.ui.cerrarCapa('capa-voto');
        seleccionar(null);
        mostrarBloqueo();
    }

    function mostrarBloqueo() {
        $('cb-clave').value = '';
        $('cb-error').textContent = '';
        SE.ui.abrirCapa('capa-bloqueo', 'cb-clave');
    }

    function desbloquear() {
        const espera = S.esperaRestante('clave');
        if (espera) {
            $('cb-error').textContent = `Demasiados intentos. Espera ${espera} segundos.`;
            return;
        }
        const clave = $('cb-clave').value;
        // Pulsar Enter con el campo vacío no cuenta como intento (no bloquea al miembro de mesa)
        if (!clave) {
            $('cb-error').textContent = 'Escribe la clave de mesa.';
            $('cb-clave').focus();
            return;
        }
        let ok = false;
        try {
            ok = S.desbloquearUrna(config, clave);
        } catch (error) {
            $('cb-error').textContent = 'No se pudo habilitar la urna. Llama al comité electoral.';
            return;
        }
        if (!ok) {
            $('cb-error').textContent = S.registrarFallo('clave') ? 'Clave incorrecta. Demasiados intentos: espera 30 segundos.' : 'Clave incorrecta.';
            $('cb-clave').value = '';
            $('cb-clave').focus();
            return;
        }
        S.limpiarFallos('clave');
        SE.ui.cerrarCapa('capa-bloqueo');
        cambiarPestana('votar');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        SE.ui.toast('Urna habilitada para el siguiente votante.');
    }

    function abrirAccesoComite() {
        $('cp-pin').value = '';
        $('cp-error').textContent = '';
        SE.ui.abrirCapa('capa-pin', 'cp-pin');
    }

    function iniciar() {
        $('ur-opciones').addEventListener('click', e => {
            const opcion = e.target.closest('.opcion-voto');
            if (opcion) seleccionar(Number(opcion.dataset.id));
        });
        // Flechas para moverse entre opciones (accesibilidad)
        $('ur-opciones').addEventListener('keydown', e => {
            if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
            const botones = Array.from(document.querySelectorAll('#ur-opciones .opcion-voto'));
            const i = botones.indexOf(document.activeElement);
            if (i === -1) return;
            e.preventDefault();
            const siguiente = botones[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + botones.length) % botones.length];
            siguiente.focus();
        });
        $('ur-confirmar').addEventListener('click', pedirConfirmacion);
        $('cv-cambiar').addEventListener('click', () => SE.ui.cerrarCapa('capa-voto'));
        $('cv-confirmar').addEventListener('click', votar);
        $('ur-tab-votar').addEventListener('click', () => cambiarPestana('votar'));
        $('ur-tab-candidatos').addEventListener('click', () => cambiarPestana('candidatos'));
        $('cb-form').addEventListener('submit', e => { e.preventDefault(); desbloquear(); });

        $('ur-comite').addEventListener('click', abrirAccesoComite);
        document.querySelectorAll('.ur-comite-btn').forEach(b => b.addEventListener('click', abrirAccesoComite));
        $('cp-cancelar').addEventListener('click', () => SE.ui.cerrarCapa('capa-pin'));
        $('cp-form').addEventListener('submit', e => {
            e.preventDefault();
            const resultado = SE.app.intentarPin($('cp-pin').value);
            if (!resultado.ok) {
                $('cp-error').textContent = resultado.error;
                $('cp-pin').value = '';
                $('cp-pin').focus();
                return;
            }
            ['capa-pin', 'capa-bloqueo', 'capa-voto'].forEach(id => { if (SE.ui.capaAbierta(id)) SE.ui.cerrarCapa(id); });
            SE.app.salirPantallaCompleta();
            SE.app.ruta();
        });
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            if (SE.ui.capaAbierta('capa-pin')) SE.ui.cerrarCapa('capa-pin');
            else if (SE.ui.capaAbierta('capa-voto')) SE.ui.cerrarCapa('capa-voto');
        });
    }

    SE.urna = { iniciar, mostrar };
})();

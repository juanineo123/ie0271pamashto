// app.js
// Arranque y navegación. Decide qué pantalla mostrar según lo guardado en esta PC:
//   sin configuración            → portada / asistente de instalación
//   comité identificado con PIN  → panel
//   mesa abierta o urna bloqueada → urna (nunca el panel: recargar no da acceso)
//   en otro caso                 → acceso del comité
// La sesión del comité vive solo en memoria: al recargar o tras 5 minutos sin uso, se pide el PIN otra vez.

(function () {
    'use strict';
    const SE = window.SE;
    const S = SE.store;
    const $ = id => document.getElementById(id);

    const INACTIVIDAD_MS = 5 * 60 * 1000;
    let sesion = false;
    let temporizador = null;

    // Como módulo de la plataforma El Profe Caicedo (window.SE_PLATAFORMA, lo pone tools/copiar-a-plataforma.js),
    // el comité vuelve al panel igual que desde los demás módulos. En la urna nunca se muestra.
    const VOLVER = window.SE_PLATAFORMA === true ? '../dashboard.html' : '';

    // Si se llegó desde el panel, se vuelve ATRÁS en el historial: el navegador muestra el panel tal como quedó,
    // al instante y sin recargarlo (sin su pantalla de carga). Si no, se abre el panel normalmente.
    const DESDE_PANEL = (() => {
        try { return new URL(document.referrer).origin === location.origin && /\/dashboard\.html$/.test(new URL(document.referrer).pathname); } catch (error) { return false; }
    })();

    function enlaceVolver(el) {
        if (!el) return;
        el.hidden = !VOLVER;
        if (!VOLVER || el.dataset.volver) return;
        el.href = VOLVER;
        el.dataset.volver = '1';
        el.addEventListener('click', e => {
            if (DESDE_PANEL && history.length > 1) {
                e.preventDefault();
                history.back();
            }
        });
    }

    function ruta() {
        const estado = S.leer();
        if (estado.sinAcceso) {
            document.body.innerHTML = `<div class="min-h-screen grid place-items-center p-6"><div class="card max-w-md p-8 text-center">
                <h1 class="text-xl font-bold">Este navegador no permite guardar datos</h1>
                <p class="mt-2 text-slate-600">Abre el sistema en Chrome, Edge o Firefox sin el modo privado o de invitado.</p></div></div>`;
            return;
        }
        if (!estado.config) {
            sesion = false;
            SE.asistente.mostrarBienvenida(estado);
            return;
        }
        const mesa = estado.mesa;
        if (sesion) {
            SE.panel.mostrar(estado);
            return;
        }
        if (mesa && !estado.mesaDanada && (mesa.estado === 'abierta' || mesa.bloqueada)) {
            SE.urna.mostrar(estado);
            return;
        }
        mostrarAcceso(estado);
    }

    function mostrarAcceso(estado) {
        const config = estado.config;
        const mesa = estado.mesa;
        SE.ui.mostrarVista('acceso');
        SE.ui.aplicarTema(config.color);
        document.title = `${config.titulo} · ${config.colegio}`;
        $('ac-insignia').src = config.insignia || 'img/escudo.svg';
        $('ac-colegio').textContent = config.colegio;
        $('ac-titulo').textContent = config.titulo;
        const textoEstado = !mesa ? 'Revisar datos de la mesa' : { preparada: 'Mesa preparada', abierta: 'Mesa abierta', cerrada: 'Mesa cerrada' }[mesa.estado];
        $('ac-mesa').innerHTML = `<i class="fas fa-desktop"></i>${SE.util.esc(mesa && mesa.nombre ? mesa.nombre : 'Esta PC')}<span class="opacity-60">|</span>${textoEstado}`;
        $('ac-urna').hidden = !(mesa && mesa.estado === 'abierta' && !estado.mesaDanada);
        $('ac-web').hidden = !config.web;
        if (config.web) $('ac-web').href = config.web;
        enlaceVolver($('ac-volver'));
        $('ac-pin').value = '';
        $('ac-error').textContent = '';
        $('ac-pin').focus();
    }

    // Verifica el PIN con espera de 30 s después de 5 intentos fallidos (la espera resiste F5)
    function intentarPin(pin) {
        const espera = S.esperaRestante('pin');
        if (espera) return { ok: false, error: `Demasiados intentos. Espera ${espera} segundos.` };
        if (!pin) return { ok: false, error: 'Escribe el PIN.' };
        const config = S.leer().config;
        if (!S.verificarPin(config, pin)) {
            if (S.registrarFallo('pin')) return { ok: false, error: 'PIN incorrecto. Demasiados intentos: espera 30 segundos.' };
            return { ok: false, error: 'PIN incorrecto.' };
        }
        S.limpiarFallos('pin');
        iniciarSesion();
        return { ok: true };
    }

    function iniciarSesion() {
        sesion = true;
        reiniciarTemporizador();
    }

    function cerrarSesion(sinRuta) {
        sesion = false;
        clearTimeout(temporizador);
        if (!sinRuta) ruta();
    }

    function reiniciarTemporizador() {
        clearTimeout(temporizador);
        if (!sesion) return;
        temporizador = setTimeout(() => {
            if (!sesion) return;
            sesion = false;
            ['capa-confirmar'].forEach(id => { if (SE.ui.capaAbierta(id)) $('cc-cancelar').click(); });
            ruta();
            SE.ui.toast('Sesión del comité cerrada por inactividad.', 'info');
        }, INACTIVIDAD_MS);
    }

    // Al pasar a la urna se cierra la sesión: el alumno no puede volver al panel sin el PIN
    function irAUrna() {
        sesion = false;
        clearTimeout(temporizador);
        pantallaCompleta();
        ruta();
    }

    function pantallaCompleta() {
        const el = document.documentElement;
        if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => { /* el navegador no lo permitió */ });
    }

    function salirPantallaCompleta() {
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    }

    function alTerminarAsistente(eraEdicion, cancelado) {
        if (eraEdicion) {
            ruta();
            if (!cancelado) SE.ui.toast('Configuración actualizada.');
            return;
        }
        iniciarSesion();
        ruta();
        SE.ui.toast('¡Listo! El sistema está configurado. Abre la mesa cuando empiece la votación.');
    }

    function iniciar() {
        SE.ui.iniciar();
        enlaceVolver($('as-volver'));
        SE.asistente.iniciar();
        SE.urna.iniciar();
        SE.panel.iniciar();

        $('ac-form').addEventListener('submit', e => {
            e.preventDefault();
            const r = intentarPin($('ac-pin').value);
            if (!r.ok) {
                $('ac-error').textContent = r.error;
                $('ac-pin').value = '';
                $('ac-pin').focus();
                return;
            }
            ruta();
        });
        $('ac-urna').addEventListener('click', irAUrna);

        ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (sesion) reiniciarTemporizador(); }, { passive: true }));

        // Otra pestaña cambió los datos: se actualiza la pantalla (salvo a mitad del asistente)
        window.addEventListener('storage', () => {
            if ($('vista-asistente').hidden) ruta();
        });

        window.addEventListener('error', () => SE.ui.toast('Ocurrió un error inesperado. Si se repite, descarga un respaldo y recarga la página.', 'error'));

        try {
            S.migrarLegado();
        } catch (error) {
            SE.ui.toast('No se pudieron leer los datos de la versión anterior.', 'warn');
        }
        ruta();
        quitarArranque();
    }

    // La pantalla de carga se desvanece en cuanto el sistema está listo (regla de oro: nada aparece de golpe)
    function quitarArranque() {
        const a = $('arranque');
        if (!a) return;
        requestAnimationFrame(() => {
            a.classList.add('saliendo');
            setTimeout(() => a.remove(), 400);
        });
        // Con el sistema ya visible, el generador de PDF se trae en segundo plano: el acta saldrá al instante
        setTimeout(() => { if (SE.acta && SE.acta.cargarJsPDF) SE.acta.cargarJsPDF().catch(() => {}); }, 2500);
    }

    SE.app = { ruta, intentarPin, cerrarSesion, irAUrna, salirPantallaCompleta, alTerminarAsistente, enlaceVolver };
    iniciar();
})();

// ui.js
// Piezas de pantalla compartidas: tema de color, vistas, capas (modales), avisos y confirmaciones.

(function () {
    'use strict';
    const SE = window.SE;
    const U = SE.util;
    const $ = id => document.getElementById(id);

    // ---- Tema con el color institucional ----
    function aplicarTema(color) {
        const base = U.hexColor(color, '#1f4fe0');
        const brand = U.legibleOnWhiteText(base);
        const [r, g, b] = U.hexToRgb(brand);
        const root = document.documentElement.style;
        root.setProperty('--brand', brand);
        root.setProperty('--brand-strong', U.mix(brand, 0.82, [0, 0, 0]));
        root.setProperty('--brand-soft', U.mix(brand, 0.08));
        root.setProperty('--brand-ring', `rgba(${r}, ${g}, ${b}, .22)`);
    }

    // ---- Entrada suave (regla de oro): reinicia la animación aunque el elemento ya la tuviera ----
    function entrar(el, clase = 'entrar') {
        if (!el) return;
        el.classList.remove(clase);
        void el.offsetWidth; // fuerza a que la animación vuelva a empezar
        el.classList.add(clase);
        el.addEventListener('animationend', () => el.classList.remove(clase), { once: true });
    }

    // ---- Vistas: solo una visible a la vez; la nueva entra suavemente ----
    function mostrarVista(nombre) {
        const nueva = $(`vista-${nombre}`);
        const cambio = nueva && nueva.hidden;
        document.querySelectorAll('.vista').forEach(v => { v.hidden = v !== nueva; });
        if (cambio) entrar(nueva, 'aparecer');
        window.scrollTo(0, 0);
    }

    // ---- Capas ----
    const abiertas = [];

    function actualizarInert() {
        const hayCapa = abiertas.length > 0;
        document.querySelectorAll('.vista').forEach(v => { v.inert = hayCapa; });
        document.querySelectorAll('.capa').forEach(capa => {
            // Solo la capa de arriba recibe clics y teclado
            capa.inert = capa.classList.contains('is-open') && capa !== abiertas[abiertas.length - 1];
        });
        document.body.style.overflow = hayCapa ? 'hidden' : '';
    }

    function abrirCapa(id, focoId) {
        const capa = $(id);
        if (!capa.classList.contains('is-open')) {
            capa.classList.add('is-open');
            capa.setAttribute('aria-hidden', 'false');
            abiertas.push(capa);
        }
        actualizarInert();
        if (focoId) {
            const el = $(focoId);
            if (el) el.focus();
        }
    }

    function cerrarCapa(id) {
        const capa = $(id);
        capa.classList.remove('is-open');
        capa.setAttribute('aria-hidden', 'true');
        const i = abiertas.indexOf(capa);
        if (i !== -1) abiertas.splice(i, 1);
        actualizarInert();
    }

    const capaAbierta = id => $(id).classList.contains('is-open');

    // ---- Aviso breve ----
    let toastTimer = null;
    function toast(mensaje, tipo = 'ok') {
        $('toast-texto').textContent = mensaje;
        $('toast-icono').className = {
            ok: 'fas fa-circle-check text-green-600 text-xl',
            warn: 'fas fa-circle-exclamation text-amber-500 text-xl',
            error: 'fas fa-circle-xmark text-red-600 text-xl'
        }[tipo] || 'fas fa-circle-info text-sky-600 text-xl';
        $('toast').classList.add('is-open');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => $('toast').classList.remove('is-open'), 3600);
    }

    // ---- Confirmación (opcionalmente pidiendo escribir una palabra) ----
    let resolverConfirmacion = null;

    function confirmar({ titulo, texto, boton = 'Aceptar', palabra = '', peligro = false, icono = 'fa-circle-question' }) {
        if (resolverConfirmacion) resolverConfirmacion(false);
        $('cc-titulo').textContent = titulo;
        $('cc-texto').textContent = texto;
        $('cc-icono').className = `flex-shrink-0 h-12 w-12 rounded-full grid place-items-center text-xl ${peligro ? 'bg-red-50 text-red-700' : 'bg-[color:var(--brand-soft)] text-brand'}`;
        $('cc-icono').innerHTML = `<i class="fas ${U.esc(icono)}"></i>`;
        $('cc-aceptar').textContent = boton;
        $('cc-aceptar').className = `btn ${peligro ? 'btn-danger' : 'btn-primary'}`;
        $('cc-palabra-box').hidden = !palabra;
        $('cc-palabra-txt').textContent = palabra;
        $('cc-palabra').value = '';
        $('cc-form').dataset.palabra = palabra;
        $('cc-aceptar').disabled = !!palabra;
        abrirCapa('capa-confirmar', palabra ? 'cc-palabra' : 'cc-aceptar');
        return new Promise(resolve => { resolverConfirmacion = resolve; });
    }

    function terminarConfirmacion(valor) {
        cerrarCapa('capa-confirmar');
        const resolve = resolverConfirmacion;
        resolverConfirmacion = null;
        if (resolve) resolve(valor);
    }

    function iniciar() {
        $('cc-palabra').addEventListener('input', () => {
            $('cc-aceptar').disabled = $('cc-palabra').value.trim().toUpperCase() !== $('cc-form').dataset.palabra;
        });
        $('cc-form').addEventListener('submit', e => {
            e.preventDefault();
            if (!$('cc-aceptar').disabled) terminarConfirmacion(true);
        });
        $('cc-cancelar').addEventListener('click', () => terminarConfirmacion(false));
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && capaAbierta('capa-confirmar')) terminarConfirmacion(false);
        });
    }

    function marcarError(input, invalido) {
        if (input) input.classList.toggle('is-invalid', !!invalido);
    }

    // Lee un archivo JSON elegido por el usuario
    async function leerJSON(file) {
        const texto = await U.readFileText(file);
        try {
            return JSON.parse(texto);
        } catch (error) {
            throw new Error('El archivo no tiene un formato válido.');
        }
    }

    SE.ui = { aplicarTema, mostrarVista, entrar, abrirCapa, cerrarCapa, capaAbierta, toast, confirmar, marcarError, leerJSON, iniciar };
})();

// nucleo.js
// Utilidades, almacenamiento y reglas de la elección. No toca la pantalla.
// Todo se guarda en el navegador de esta PC (localStorage), en cuatro claves:
//   se2_config    configuración de la elección (la misma en todas las PCs; se exporta/importa)
//   se2_mesa      estado y conteo de ESTA mesa
//   se2_historial votaciones archivadas en esta PC
//   se2_borrador  avance del asistente de instalación (sin PIN ni clave)

(function () {
    'use strict';
    const SE = window.SE = window.SE || {};

    // ====================================================================
    // UTILIDADES
    // ====================================================================
    const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ESC[c]);
    const clone = value => JSON.parse(JSON.stringify(value));

    function text(value, max, fallback = '') {
        if (typeof value !== 'string') return fallback;
        const clean = value.replace(/\s+/g, ' ').trim().slice(0, max);
        return clean || fallback;
    }

    function lines(value, maxItems, maxLength) {
        const items = Array.isArray(value) ? value : (typeof value === 'string' ? value.split(/\r?\n/) : []);
        return items.map(item => text(item, maxLength)).filter(Boolean).slice(0, maxItems);
    }

    // Solo imágenes incrustadas o archivos que vienen con el sitio (nunca URLs externas)
    function image(value, fallback = '') {
        if (typeof value !== 'string') return fallback;
        if (/^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(value)) return value;
        if (/^(\.\.\/)?(imagen|img)\/[\w.\-]+$/i.test(value)) return value;
        return fallback;
    }

    const hexColor = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback);

    function safeLink(value) {
        if (typeof value !== 'string') return '';
        const v = value.trim().slice(0, 200);
        if (/^https?:\/\/[^\s<>"']+$/i.test(v)) return v;
        if (/^(\.\.?\/)*[\w\-./]+\.html?([#?][\w\-=&%.]*)?$/i.test(v)) return v;
        return '';
    }

    function randomHex(bytes) {
        const data = new Uint8Array(bytes);
        crypto.getRandomValues(data);
        return Array.from(data, b => b.toString(16).padStart(2, '0')).join('');
    }

    const randomId = prefix => `${prefix}-${randomHex(6).toUpperCase()}`;

    function slug(value) {
        return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'colegio';
    }

    // SHA-256 en JavaScript puro: funciona también sin HTTPS (abriendo el archivo o en la red del colegio),
    // donde crypto.subtle no está disponible.
    const sha256 = (() => {
        const K = [];
        const H0 = [];
        const isPrime = n => { for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
        const frac = x => ((x - Math.floor(x)) * 0x100000000) | 0;
        for (let n = 2; K.length < 64; n++) {
            if (!isPrime(n)) continue;
            if (H0.length < 8) H0.push(frac(Math.pow(n, 1 / 2)));
            K.push(frac(Math.pow(n, 1 / 3)));
        }
        const ror = (x, n) => (x >>> n) | (x << (32 - n));

        return function (message) {
            const bytes = new TextEncoder().encode(String(message));
            const length = bytes.length;
            const padded = new Uint8Array(((length + 9 + 63) >> 6) << 6);
            padded.set(bytes);
            padded[length] = 0x80;
            const view = new DataView(padded.buffer);
            const bits = length * 8;
            view.setUint32(padded.length - 8, Math.floor(bits / 0x100000000));
            view.setUint32(padded.length - 4, bits >>> 0);

            const H = H0.slice();
            const W = new Int32Array(64);
            for (let offset = 0; offset < padded.length; offset += 64) {
                for (let t = 0; t < 16; t++) W[t] = view.getUint32(offset + t * 4);
                for (let t = 16; t < 64; t++) {
                    const x = W[t - 15], y = W[t - 2];
                    const s0 = ror(x, 7) ^ ror(x, 18) ^ (x >>> 3);
                    const s1 = ror(y, 17) ^ ror(y, 19) ^ (y >>> 10);
                    W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
                }
                let [a, b, c, d, e, f, g, h] = H;
                for (let t = 0; t < 64; t++) {
                    const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + W[t]) | 0;
                    const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
                    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
                }
                H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
                H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
            }
            return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
        };
    })();

    // ---- Colores ----
    function hexToRgb(hex) {
        const v = String(hex || '#000000').replace('#', '');
        return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) || 0);
    }
    const rgbToHex = rgb => '#' + rgb.map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('');

    function luminance(rgb) {
        const [r, g, b] = rgb.map(c => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    // Oscurece el color hasta que el texto blanco encima se lea bien (contraste ≥ 4.5:1)
    function legibleOnWhiteText(hex) {
        let rgb = hexToRgb(hex);
        for (let i = 0; i < 20 && (1.05 / (luminance(rgb) + 0.05)) < 4.5; i++) rgb = rgb.map(c => c * 0.88);
        return rgbToHex(rgb);
    }

    const mix = (hex, amount, base = [255, 255, 255]) =>
        rgbToHex(hexToRgb(hex).map((c, i) => base[i] + (c - base[i]) * amount));

    function formatFecha(iso, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
        if (!iso) return '';
        const [year, month, day] = String(iso).split('-').map(Number);
        const date = new Date(year, month - 1, day);
        return isNaN(date) ? '' : date.toLocaleDateString('es-PE', opts);
    }

    function formatHora(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        return isNaN(d) ? '—' : d.toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function downloadJSON(data, filename) {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    }

    function readFileText(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
            reader.readAsText(file);
        });
    }

    // Achica y comprime la imagen elegida (localStorage tiene poco espacio)
    function readImage(file, maxSize = 400) {
        return new Promise((resolve, reject) => {
            if (!file || !/^image\//.test(file.type)) {
                reject(new Error('El archivo elegido no es una imagen.'));
                return;
            }
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                resolve(canvas.toDataURL('image/jpeg', 0.85));
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error('No se pudo leer la imagen.'));
            };
            img.src = url;
        });
    }

    // Logo provisional con las iniciales de la lista
    function placeholderLogo(nombre, color) {
        const initials = (nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2)
            .map(word => word[0]).join('').toUpperCase().replace(/[&<>"']/g, '') || '?';
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${hexColor(color, '#64748b')}"/>` +
            `<text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Arial,sans-serif" font-size="40" font-weight="bold" fill="#fff">${initials}</text></svg>`;
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    const votos = n => `${n} voto${Number(n) === 1 ? '' : 's'}`;

    SE.util = {
        votos, esc, clone, text, lines, image, hexColor, safeLink, randomHex, randomId, slug, sha256,
        hexToRgb, rgbToHex, legibleOnWhiteText, mix, formatFecha, formatHora,
        downloadJSON, readFileText, readImage, placeholderLogo
    };

    // ====================================================================
    // MODELO DE LA ELECCIÓN
    // ====================================================================
    const KEYS = {
        config: 'se2_config', mesa: 'se2_mesa', historial: 'se2_historial', borrador: 'se2_borrador', consolidado: 'se2_consolidado',
        danado: 'se2_datos_danados', ultimoRespaldo: 'se2_ultimo_respaldo', intentos: 'se2_intentos'
    };
    const LEGACY_KEYS = ['config_eleccion', 'config_sistema', 'elecciones_votos', 'elecciones_historial', 'pc_name', 'ha_votado'];
    const TIPOS = { config: 'config-sistema-electoral', acta: 'acta-mesa-sistema-electoral', respaldo: 'respaldo-sistema-electoral' };
    const MAX_LISTAS = 8;
    const PALETA = ['#2563eb', '#dc2626', '#7c3aed', '#db2777', '#0d9488', '#ea580c', '#4f46e5', '#65a30d'];
    const COLOR_DEFECTO = '#1f4fe0';

    // Ids 3 y 4: voto en blanco y viciado (se conservan para que los conteos antiguos sigan valiendo)
    const ESPECIALES = [
        { id: 3, nombre: 'Voto en blanco', lema: 'No elijo a ninguna lista', etiqueta: 'VOTO EN BLANCO', color: '#059669', esLista: false, logo: 'img/votoenblanco.jpg', integrantes: [], propuestas: ['Marca esta opción si no deseas apoyar a ninguna lista.'] },
        { id: 4, nombre: 'Voto viciado', lema: 'Anulo mi voto', etiqueta: 'VOTO VICIADO', color: '#d97706', esLista: false, logo: 'img/viciado.jpg', integrantes: [], propuestas: ['Marca esta opción si deseas anular tu voto.'] }
    ];
    const RESERVED_IDS = ESPECIALES.map(e => e.id);

    // Datos que traía la versión anterior (I.E. 0271 Pamashto) cuando nadie los había personalizado.
    // Solo se usan al migrar una PC que ya tenía votos o configuración de esa versión.
    const LEGADO_PAMASHTO = {
        colegio: 'I.E. 0271 Pamashto · Lamas',
        insignia: '../imagen/insignia.jpg',
        titulo: 'Elecciones Estudiantiles 2026',
        fecha: '2026-12-11',
        periodo: 'Gestión 2026',
        web: '../index.html',
        listas: [
            { id: 1, nombre: 'LA VOZ ESTUDIANTIL', lema: 'LA VOZ ESTUDIANTIL', etiqueta: 'LISTA 1', color: '#3B82F6', logo: '../imagen/lista1.jpg', integrantes: [],
              propuestas: ['Implementar áreas de estudio recreativas', 'Mejorar la conectividad WiFi en todo el colegio', 'Organizar torneos deportivos interaulas mensuales', 'Crear un programa de tutorías entre estudiantes'] },
            { id: 2, nombre: 'VOZ LIDERAZGO Y COMPROMISO', lema: 'VOZ LIDERAZGO Y COMPROMISO', etiqueta: 'LISTA 2', color: '#EF4444', logo: '../imagen/lista2.jpg', integrantes: [],
              propuestas: ['Implementar máquinas expendedoras saludables', 'Crear espacios verdes y áreas de relajación', 'Establecer un día cultural mensual', 'Mejorar la infraestructura deportiva'] }
        ]
    };

    function configVacia() {
        return {
            tipo: TIPOS.config, version: 2, id: randomId('EL'),
            colegio: '', insignia: '', color: COLOR_DEFECTO,
            titulo: '', fecha: '', periodo: '', web: '', asistenciaOnpe: true,
            comite: { presidente: '', secretario: '', vocal: '' },
            seguridad: { sal: '', pin: '', clave: '' },
            listas: [0, 1].map(i => ({ ...nuevaLista([], i), id: i + 1 }))
        };
    }

    function nuevaLista(listas, index) {
        const ids = [...RESERVED_IDS, ...listas.map(l => Number(l.id) || 0)];
        return {
            id: Math.max(0, ...ids) + 1, nombre: '', lema: '', etiqueta: `LISTA ${index + 1}`,
            color: PALETA[index % PALETA.length], logo: '', integrantes: [], propuestas: []
        };
    }

    // Todo lo que viene de localStorage o de un archivo pasa por aquí antes de usarse
    function normalizarConfig(data) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
        const listasIn = Array.isArray(data.listas) ? data.listas : [];
        const used = new Set(RESERVED_IDS);
        let nextId = Math.max(...RESERVED_IDS, ...listasIn.map(l => Number(l && l.id) || 0)) + 1;
        const listas = listasIn.slice(0, MAX_LISTAS).map((raw, index) => {
            const l = raw && typeof raw === 'object' ? raw : {};
            let id = Number(l.id);
            if (!Number.isInteger(id) || id < 1 || used.has(id)) id = nextId++;
            used.add(id);
            return {
                id,
                nombre: text(l.nombre, 60),
                lema: text(l.lema, 80),
                etiqueta: text(l.etiqueta, 20, `LISTA ${index + 1}`),
                color: hexColor(l.color, PALETA[index % PALETA.length]),
                logo: image(l.logo),
                integrantes: lines(l.integrantes, 12, 80),
                propuestas: lines(l.propuestas, 10, 160)
            };
        });
        const comite = data.comite && typeof data.comite === 'object' ? data.comite : {};
        const seg = data.seguridad && typeof data.seguridad === 'object' ? data.seguridad : {};
        const hash = v => (/^[0-9a-f]{64}$/.test(v) ? v : '');
        return {
            tipo: TIPOS.config,
            version: 2,
            id: /^EL-[0-9A-F]{12}$/.test(data.id) ? data.id : randomId('EL'),
            colegio: text(data.colegio, 80),
            insignia: image(data.insignia),
            color: hexColor(data.color, COLOR_DEFECTO),
            titulo: text(data.titulo, 70),
            fecha: /^\d{4}-\d{2}-\d{2}$/.test(data.fecha) ? data.fecha : '',
            periodo: text(data.periodo, 40),
            web: safeLink(data.web),
            asistenciaOnpe: true, // con asistencia técnica de la ONPE: siempre (no es opcional)
            comite: { presidente: text(comite.presidente, 60), secretario: text(comite.secretario, 60), vocal: text(comite.vocal, 60) },
            seguridad: { sal: /^[0-9a-f]{32}$/.test(seg.sal) ? seg.sal : '', pin: hash(seg.pin), clave: hash(seg.clave) },
            listas
        };
    }

    // Devuelve el primer problema que impide usar la configuración, o null si está completa
    function problemaConfig(c) {
        if (!c) return 'No hay configuración.';
        if (c.colegio.length < 3) return 'Falta el nombre del colegio.';
        if (c.titulo.length < 3) return 'Falta el título de la elección.';
        if (!c.listas.length) return 'Agrega al menos una lista.';
        const sinNombre = c.listas.findIndex(l => !l.nombre);
        if (sinNombre !== -1) return `Falta el nombre de la lista ${sinNombre + 1}.`;
        if (!c.comite.presidente || !c.comite.secretario || !c.comite.vocal) return 'Faltan los nombres del comité electoral.';
        if (!c.seguridad.sal || !c.seguridad.pin || !c.seguridad.clave) return 'Faltan el PIN del comité o la clave de mesa.';
        return null;
    }

    // ---- Límite de intentos del PIN y de la clave de mesa ----
    // Se guarda en el navegador: recargar la página (F5) no reinicia la espera.
    const MAX_FALLOS = 5;
    const ESPERA_MS = 30000;

    function leerIntentos() {
        try {
            const data = JSON.parse(localStorage.getItem(KEYS.intentos));
            return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
        } catch (error) {
            return {};
        }
    }

    function guardarIntentos(data) {
        try { localStorage.setItem(KEYS.intentos, JSON.stringify(data)); } catch (error) { /* sin espacio */ }
    }

    // Segundos que faltan para poder intentar de nuevo (0 si ya se puede)
    function esperaRestante(tipo) {
        const r = leerIntentos()[tipo];
        const hasta = r && Number(r.hasta) || 0;
        const resto = hasta - Date.now();
        // Una espera mayor a la normal (p. ej., se atrasó el reloj de la PC) se ignora
        return resto > 0 && resto <= ESPERA_MS ? Math.ceil(resto / 1000) : 0;
    }

    // Anota un intento fallido; devuelve true si con este se activó la espera
    function registrarFallo(tipo) {
        const data = leerIntentos();
        const fallos = (Number(data[tipo] && data[tipo].fallos) || 0) + 1;
        const bloquea = fallos >= MAX_FALLOS;
        data[tipo] = bloquea ? { fallos: 0, hasta: Date.now() + ESPERA_MS } : { fallos, hasta: 0 };
        guardarIntentos(data);
        return bloquea;
    }

    function limpiarFallos(tipo) {
        const data = leerIntentos();
        if (!data[tipo]) return;
        delete data[tipo];
        guardarIntentos(data);
    }

    const hashSecreto = (valor, sal) => sha256(`${sal}|${valor}`);
    const verificarPin = (config, pin) => !!config && !!pin && hashSecreto(pin, config.seguridad.sal) === config.seguridad.pin;
    const verificarClave = (config, clave) => !!config && !!clave && hashSecreto(clave, config.seguridad.sal) === config.seguridad.clave;

    // Opciones de la cédula: las listas y, al final, el voto en blanco y el viciado
    function opciones(config) {
        return config.listas.map(l => ({ ...l, esLista: true })).concat(clone(ESPECIALES));
    }

    const logoDe = opcion => opcion.logo || placeholderLogo(opcion.nombre, opcion.color);

    // Copia mínima de las opciones que se guarda junto a cada acta o votación archivada
    const resumenOpciones = ops => ops.map(o => ({ id: o.id, siglas: o.nombre, etiqueta: o.etiqueta, color: o.color, esLista: o.esLista !== false }));

    // ====================================================================
    // MESA (conteo de esta PC)
    // ====================================================================
    function mesaNueva(config, nombre = '') {
        return {
            id: randomId('M'), nombre: text(nombre, 40), eleccion: config ? config.id : '',
            estado: 'preparada', apertura: null, cierre: null,
            votos: {}, registro: [], migrados: 0, bloqueada: false
        };
    }

    const isoOrNull = v => (typeof v === 'string' && !isNaN(new Date(v)) ? v : null);

    function normalizarVotos(votos) {
        const out = {};
        if (votos && typeof votos === 'object') {
            Object.keys(votos).forEach(key => {
                const n = Number(votos[key]);
                if (/^\d+$/.test(key) && Number.isInteger(n) && n >= 0) out[key] = n;
            });
        }
        return out;
    }

    function normalizarMesa(m) {
        if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
        return {
            id: /^M-[0-9A-F]{12}$/.test(m.id) ? m.id : randomId('M'),
            nombre: text(m.nombre, 40),
            eleccion: typeof m.eleccion === 'string' ? m.eleccion : '',
            estado: ['preparada', 'abierta', 'cerrada'].includes(m.estado) ? m.estado : 'preparada',
            apertura: isoOrNull(m.apertura),
            cierre: isoOrNull(m.cierre),
            votos: normalizarVotos(m.votos),
            registro: Array.isArray(m.registro) ? m.registro.filter(v => isoOrNull(v)) : [],
            migrados: Number.isInteger(m.migrados) && m.migrados > 0 ? m.migrados : 0,
            bloqueada: m.bloqueada === true
        };
    }

    const totalVotos = votos => Object.values(votos || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);

    // El conteo debe coincidir con el registro (anónimo) de la hora de cada voto
    function integridad(mesa) {
        const conteo = totalVotos(mesa.votos);
        const registro = mesa.registro.length + mesa.migrados;
        return { ok: conteo === registro, conteo, registro };
    }

    // ====================================================================
    // ALMACENAMIENTO
    // ====================================================================
    function leerClave(key) {
        let raw;
        try {
            raw = localStorage.getItem(key);
        } catch (error) {
            return { estado: 'sin-acceso' };
        }
        if (raw === null) return { estado: 'vacio' };
        try {
            return { estado: 'ok', valor: JSON.parse(raw) };
        } catch (error) {
            return { estado: 'danado', raw };
        }
    }

    function escribir(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            throw new Error('No hay espacio para guardar en este navegador. Usa imágenes más livianas.');
        }
    }

    function normalizarRegistroHistorial(r) {
        if (!r || typeof r !== 'object') return null;
        const listas = Array.isArray(r.listas) ? r.listas.filter(l => l && Number.isInteger(Number(l.id))).map(l => ({
            id: Number(l.id), siglas: text(l.siglas, 60, '—'), etiqueta: text(l.etiqueta, 20), color: hexColor(l.color, '#64748b'), esLista: l.esLista !== false
        })) : [];
        return {
            date: isoOrNull(r.date) || new Date(0).toISOString(),
            pcName: text(r.pcName, 40, 'No identificada'),
            totalVotes: Number(r.totalVotes) || 0,
            votes: normalizarVotos(r.votes),
            colegio: text(r.colegio, 80),
            apertura: isoOrNull(r.apertura),
            cierre: isoOrNull(r.cierre),
            listas
        };
    }

    // Estado completo guardado en esta PC. Nunca lanza errores: informa lo dañado.
    function leer() {
        const c = leerClave(KEYS.config);
        const m = leerClave(KEYS.mesa);
        const h = leerClave(KEYS.historial);
        const b = leerClave(KEYS.borrador);
        const config = c.estado === 'ok' ? normalizarConfig(c.valor) : null;
        const mesa = m.estado === 'ok' ? normalizarMesa(m.valor) : null;
        const historial = h.estado === 'ok' && Array.isArray(h.valor) ? h.valor.map(normalizarRegistroHistorial).filter(Boolean) : [];
        let borrador = null;
        if (b.estado === 'ok' && b.valor && typeof b.valor === 'object') {
            const cfg = normalizarConfig(b.valor.config);
            if (cfg) borrador = { config: cfg, paso: Number(b.valor.paso) || 1, origen: text(b.valor.origen, 20, 'nuevo'), mesaNombre: text(b.valor.mesaNombre, 40) };
        }
        return {
            sinAcceso: c.estado === 'sin-acceso',
            config: config && !problemaConfig(config) ? config : null,
            configDanada: c.estado === 'danado' || (c.estado === 'ok' && (!config || !!problemaConfig(config))),
            mesa,
            mesaDanada: m.estado === 'danado' || (m.estado === 'ok' && !mesa),
            historialDanado: h.estado === 'danado',
            historial,
            borrador
        };
    }

    function guardarConfig(config) {
        const c = normalizarConfig(config);
        const problem = problemaConfig(c);
        if (problem) throw new Error(problem);
        escribir(KEYS.config, c);
        return c;
    }

    function guardarBorrador(borrador) {
        const copia = clone(borrador);
        escribir(KEYS.borrador, copia);
    }

    const borrarBorrador = () => localStorage.removeItem(KEYS.borrador);

    // Lee la mesa fresca, aplica el cambio y la guarda. Si los datos están dañados no escribe nada:
    // así no se pierde la evidencia y el comité decide qué hacer desde el panel.
    function cambiarMesa(fn) {
        const r = leerClave(KEYS.mesa);
        if (r.estado === 'danado' || (r.estado === 'ok' && !normalizarMesa(r.valor))) throw new Error('MESA_DANADA');
        if (r.estado !== 'ok') throw new Error('SIN_MESA');
        const mesa = normalizarMesa(r.valor);
        fn(mesa);
        escribir(KEYS.mesa, mesa);
        return mesa;
    }

    function crearMesa(config, nombre) {
        const mesa = mesaNueva(config, nombre);
        escribir(KEYS.mesa, mesa);
        return mesa;
    }

    function guardarMesa(mesa) {
        escribir(KEYS.mesa, normalizarMesa(mesa));
    }

    function emitirVoto(config, opcionId) {
        const id = Number(opcionId);
        if (!opciones(config).some(o => o.id === id)) throw new Error('OPCION_INVALIDA');
        return cambiarMesa(mesa => {
            if (mesa.estado !== 'abierta') throw new Error('MESA_NO_ABIERTA');
            if (mesa.bloqueada) throw new Error('URNA_BLOQUEADA');
            mesa.votos[id] = (mesa.votos[id] || 0) + 1;
            mesa.registro.push(new Date().toISOString());
            // La urna queda bloqueada hasta que el miembro de mesa escriba la clave (resiste F5)
            mesa.bloqueada = true;
        });
    }

    function desbloquearUrna(config, clave) {
        if (!verificarClave(config, clave)) return false;
        cambiarMesa(mesa => { mesa.bloqueada = false; });
        return true;
    }

    function abrirMesa() {
        return cambiarMesa(mesa => {
            if (mesa.estado !== 'preparada') throw new Error('La mesa ya fue abierta.');
            mesa.estado = 'abierta';
            mesa.apertura = new Date().toISOString();
            mesa.bloqueada = false;
        });
    }

    function cerrarMesa() {
        return cambiarMesa(mesa => {
            if (mesa.estado !== 'abierta') throw new Error('La mesa no está abierta.');
            mesa.estado = 'cerrada';
            mesa.cierre = new Date().toISOString();
            mesa.bloqueada = false;
        });
    }

    function leerHistorial() {
        const h = leerClave(KEYS.historial);
        return h.estado === 'ok' && Array.isArray(h.valor) ? h.valor.map(normalizarRegistroHistorial).filter(Boolean) : [];
    }

    // Guarda la votación terminada en el historial y deja la mesa lista para otra
    function archivarMesa(config) {
        const r = leerClave(KEYS.mesa);
        const mesa = r.estado === 'ok' ? normalizarMesa(r.valor) : null;
        if (!mesa) throw new Error('MESA_DANADA');
        if (mesa.estado !== 'cerrada') throw new Error('Primero cierra la mesa.');
        const historial = leerHistorial();
        historial.unshift({
            date: new Date().toISOString(),
            pcName: mesa.nombre || 'No identificada',
            totalVotes: totalVotos(mesa.votos),
            votes: { ...mesa.votos },
            colegio: config.colegio,
            apertura: mesa.apertura,
            cierre: mesa.cierre,
            listas: resumenOpciones(opciones(config))
        });
        escribir(KEYS.historial, historial);
        const nueva = { ...mesaNueva(config, mesa.nombre), id: mesa.id };
        escribir(KEYS.mesa, nueva);
        // Las actas agregadas eran de la votación anterior: si se quedaran, se sumarían a la nueva
        escribir(KEYS.consolidado, []);
        return nueva;
    }

    // Si los datos de la mesa se dañaron, se guardan aparte (para revisarlos) y se empieza en blanco
    function repararMesa(config) {
        let raw = null;
        try { raw = localStorage.getItem(KEYS.mesa); } catch (error) { /* sin acceso */ }
        if (raw !== null) {
            const guardados = leerClave(KEYS.danado);
            const lista = guardados.estado === 'ok' && Array.isArray(guardados.valor) ? guardados.valor : [];
            lista.push({ fecha: new Date().toISOString(), clave: KEYS.mesa, contenido: raw });
            try { localStorage.setItem(KEYS.danado, JSON.stringify(lista.slice(-5))); } catch (error) { /* sin espacio */ }
        }
        return crearMesa(config, '');
    }

    // ====================================================================
    // ACTA DE MESA (archivo para consolidar en la PC principal)
    // ====================================================================
    function contenidoActa(a) {
        const votos = Object.keys(a.votos).map(Number).sort((x, y) => x - y).map(id => [id, a.votos[id]]);
        return JSON.stringify([a.eleccion, a.mesa.id, a.mesa.nombre, a.apertura, a.cierre,
            a.opciones.map(o => [o.id, o.siglas, o.esLista]), votos, a.total, a.registros]);
    }

    function crearActa(config, mesa) {
        const acta = {
            tipo: TIPOS.acta, version: 2,
            eleccion: config.id, colegio: config.colegio, titulo: config.titulo,
            mesa: { id: mesa.id, nombre: mesa.nombre || 'Sin nombre' },
            apertura: mesa.apertura, cierre: mesa.cierre,
            opciones: resumenOpciones(opciones(config)),
            votos: { ...mesa.votos },
            total: totalVotos(mesa.votos),
            registros: mesa.registro.length + mesa.migrados,
            generado: new Date().toISOString()
        };
        acta.codigo = sha256(`${config.seguridad.sal}|${contenidoActa(acta)}`);
        return acta;
    }

    // Revisa un acta importada. Devuelve { acta, verificada, error }
    function revisarActa(config, data) {
        if (!data || data.tipo !== TIPOS.acta) return { error: 'El archivo no es un acta de mesa.' };
        if (data.eleccion !== config.id) return { error: 'El acta es de otra elección (otra configuración).' };
        const mesa = data.mesa && typeof data.mesa === 'object' ? data.mesa : {};
        const acta = {
            tipo: TIPOS.acta, version: 2,
            eleccion: data.eleccion, colegio: text(data.colegio, 80), titulo: text(data.titulo, 70),
            mesa: { id: /^M-[0-9A-F]{12}$/.test(mesa.id) ? mesa.id : '', nombre: text(mesa.nombre, 40, 'Sin nombre') },
            apertura: isoOrNull(data.apertura), cierre: isoOrNull(data.cierre),
            opciones: Array.isArray(data.opciones) ? data.opciones.map(o => ({
                id: Number(o && o.id), siglas: text(o && o.siglas, 60, '—'), etiqueta: text(o && o.etiqueta, 20),
                color: hexColor(o && o.color, '#64748b'), esLista: !(o && o.esLista === false)
            })) : [],
            votos: normalizarVotos(data.votos),
            total: Number(data.total) || 0,
            registros: Number(data.registros) || 0,
            generado: isoOrNull(data.generado),
            codigo: typeof data.codigo === 'string' ? data.codigo : ''
        };
        if (!acta.mesa.id) return { error: 'El acta no identifica a su mesa.' };
        const esperado = sha256(`${config.seguridad.sal}|${contenidoActa(acta)}`);
        const verificada = esperado === acta.codigo && totalVotos(acta.votos) === acta.total && acta.total === acta.registros;
        return { acta, verificada };
    }

    function leerConsolidado() {
        const r = leerClave(KEYS.consolidado);
        return r.estado === 'ok' && Array.isArray(r.valor) ? r.valor : [];
    }

    const guardarConsolidado = actas => escribir(KEYS.consolidado, actas);

    // ====================================================================
    // RESPALDO COMPLETO
    // ====================================================================
    function crearRespaldo() {
        const st = leer();
        return {
            tipo: TIPOS.respaldo, version: 2, fecha: new Date().toISOString(),
            config: st.config, mesa: st.mesa, historial: st.historial, consolidado: leerConsolidado()
        };
    }

    function restaurarRespaldo(data) {
        if (!data || data.tipo !== TIPOS.respaldo) throw new Error('El archivo no es un respaldo del sistema.');
        const config = normalizarConfig(data.config);
        const problem = problemaConfig(config);
        if (problem) throw new Error(`El respaldo está incompleto: ${problem}`);
        const mesa = normalizarMesa(data.mesa) || mesaNueva(config);
        const historial = Array.isArray(data.historial) ? data.historial.map(normalizarRegistroHistorial).filter(Boolean) : [];
        escribir(KEYS.config, config);
        escribir(KEYS.mesa, mesa);
        escribir(KEYS.historial, historial);
        escribir(KEYS.consolidado, Array.isArray(data.consolidado) ? data.consolidado : []);
        borrarBorrador();
    }

    function importarConfig(data) {
        if (!data || data.tipo !== TIPOS.config) return null;
        const config = normalizarConfig(data);
        return problemaConfig(config) ? null : config;
    }

    function restablecerTodo() {
        Object.values(KEYS).concat(LEGACY_KEYS).forEach(key => localStorage.removeItem(key));
    }

    // ====================================================================
    // MIGRACIÓN DESDE LA VERSIÓN ANTERIOR (elecciones.html)
    // Conserva los votos y el historial; la configuración queda como borrador para que el comité
    // la revise y cree su PIN y su clave de mesa (la clave anterior no se reutiliza).
    // ====================================================================
    function migrarLegado() {
        try {
            if ([KEYS.config, KEYS.mesa, KEYS.borrador].some(key => localStorage.getItem(key) !== null)) return false;
            if (!LEGACY_KEYS.some(key => localStorage.getItem(key) !== null)) return false;
        } catch (error) {
            return false;
        }
        const parse = key => { const r = leerClave(key); return r.estado === 'ok' ? r.valor : null; };
        const anterior = parse('config_eleccion');
        const sistema = parse('config_sistema') || {};
        const base = anterior && Array.isArray(anterior.listas) && anterior.listas.length ? anterior : LEGADO_PAMASHTO;
        const ruta = p => (typeof p === 'string' && /^imagen\//.test(p) ? '../' + p : p);
        let web = typeof base.web === 'string' ? base.web : '';
        if (web && !/^https?:|^\.\.\//i.test(web)) web = '../' + web;

        const config = normalizarConfig({
            colegio: base.colegio, insignia: ruta(base.insignia), color: COLOR_DEFECTO,
            titulo: base.titulo, fecha: base.fecha, periodo: base.periodo, web,
            asistenciaOnpe: true,
            comite: { presidente: sistema.presidente, secretario: sistema.secretario, vocal: sistema.vocal },
            listas: base.listas.map(l => ({ ...l, logo: ruta(l.logo) }))
        });
        const nombrePc = text(sistema.pcName, 40) || text(localStorage.getItem('pc_name'), 40);

        const votos = normalizarVotos(parse('elecciones_votos'));
        const total = totalVotos(votos);
        const mesa = mesaNueva(config, nombrePc);
        mesa.votos = votos;
        mesa.migrados = total;
        mesa.estado = total > 0 ? 'abierta' : 'preparada';

        const historialAnterior = parse('elecciones_historial');
        const historial = Array.isArray(historialAnterior) ? historialAnterior.map(normalizarRegistroHistorial).filter(Boolean) : [];

        escribir(KEYS.mesa, mesa);
        escribir(KEYS.historial, historial);
        escribir(KEYS.borrador, { config, paso: 1, origen: 'migracion', mesaNombre: nombrePc });
        return true;
    }

    SE.store = {
        KEYS, TIPOS, MAX_LISTAS, PALETA, ESPECIALES,
        configVacia, nuevaLista, normalizarConfig, problemaConfig, hashSecreto, verificarPin, verificarClave,
        esperaRestante, registrarFallo, limpiarFallos,
        opciones, logoDe, resumenOpciones, totalVotos, integridad,
        leer, guardarConfig, guardarBorrador, borrarBorrador, crearMesa, guardarMesa, cambiarMesa,
        emitirVoto, desbloquearUrna, abrirMesa, cerrarMesa, archivarMesa, repararMesa, leerHistorial,
        crearActa, revisarActa, leerConsolidado, guardarConsolidado,
        crearRespaldo, restaurarRespaldo, importarConfig, restablecerTodo, migrarLegado
    };
})();

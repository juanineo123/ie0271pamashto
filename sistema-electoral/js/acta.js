// acta.js
// Documentos PDF: acta de la mesa, acta general (varias mesas) e historial de un día.
// Usa jsPDF incluido en vendor/ (funciona sin internet).

(function () {
    'use strict';
    const SE = window.SE;
    const U = SE.util;

    // ---- Imágenes para el PDF (la insignia puede ser un archivo del sitio o una imagen incrustada) ----
    const cache = new Map();

    function cargarImagen(src) {
        if (!src || /^data:image\/svg/.test(src)) return Promise.resolve(null);
        if (cache.has(src)) return Promise.resolve(cache.get(src));
        return new Promise(resolve => {
            const img = new Image();
            img.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0);
                    const result = { data: canvas.toDataURL('image/jpeg', 0.9), width: img.naturalWidth, height: img.naturalHeight };
                    cache.set(src, result);
                    resolve(result);
                } catch (error) {
                    resolve(null); // p. ej. abierto como archivo: el navegador no deja leer la imagen
                }
            };
            img.onerror = () => resolve(null);
            img.src = src;
        });
    }

    const pct = (part, whole) => (whole > 0 ? `${(part / whole * 100).toFixed(1)}%` : '0.0%');
    const tint = (rgb, amount) => rgb.map(c => Math.round(255 - (255 - c) * amount));
    const MEDAL = { 1: [202, 138, 4], 2: [120, 130, 145], 3: [176, 101, 52] };
    // Color de los votos válidos: morado, para no confundirse con el verde del voto en blanco
    const VALIDOS_RGB = [109, 40, 217];

    // Unifica las opciones (de la configuración o de un acta guardada)
    const unificar = ops => ops.map(o => ({
        id: Number(o.id), nombre: o.nombre || o.siglas || '—', etiqueta: o.etiqueta || (o.esLista === false ? '' : 'LISTA'),
        color: U.hexColor(o.color, '#64748b'), esLista: o.esLista !== false
    }));

    // ---- El generador de PDF se carga recién cuando hace falta (así el sistema abre rápido) ----
    let promesaJsPDF = null;
    function cargarJsPDF() {
        if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve();
        if (!promesaJsPDF) {
            promesaJsPDF = new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = 'vendor/jspdf.umd.min.js';
                s.onload = () => resolve();
                s.onerror = () => { promesaJsPDF = null; s.remove(); reject(new Error('No se pudo cargar el generador de PDF (vendor/jspdf.umd.min.js).')); };
                document.head.appendChild(s);
            });
        }
        return promesaJsPDF;
    }

    // ====================================================================
    // CONSTRUCTOR DE DOCUMENTOS
    // ====================================================================
    async function documento(config, meta, dibujar) {
        await cargarJsPDF();
        if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('No se encontró el generador de PDF (vendor/jspdf.umd.min.js).');
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('p', 'mm', 'a4');
        const insignia = await cargarImagen(config.insignia);
        const brand = U.hexToRgb(U.legibleOnWhiteText(config.color));
        const accent = U.hexToRgb(U.mix(config.color, 0.55));
        const ctx = { pdf, y: 57, config, brand };

        function setText(rgb, size, style = 'normal') {
            pdf.setTextColor(...rgb);
            pdf.setFontSize(size);
            pdf.setFont('helvetica', style);
        }

        // Achica la letra hasta que el texto quepa en el ancho indicado (mm)
        function fitFont(value, maxWidth, size, minSize) {
            pdf.setFontSize(size);
            while (pdf.getTextWidth(value) > maxWidth && size > minSize) {
                size -= 0.5;
                pdf.setFontSize(size);
            }
        }

        function drawHeader(continuation) {
            const height = continuation ? 26 : 48;
            pdf.setFillColor(...brand);
            pdf.rect(0, 0, 210, height, 'F');
            pdf.setFillColor(...accent);
            pdf.rect(0, height, 210, 2, 'F');

            let x = 16;
            if (insignia && !continuation) {
                pdf.setFillColor(255, 255, 255);
                pdf.roundedRect(14, 8, 32, 32, 3, 3, 'F');
                const scale = Math.min(28 / insignia.width, 28 / insignia.height);
                const w = insignia.width * scale, h = insignia.height * scale;
                try { pdf.addImage(insignia.data, 'JPEG', 14 + (32 - w) / 2, 8 + (32 - h) / 2, w, h); } catch (error) { /* imagen no válida */ }
                x = 52;
            }
            const right = window.ONPE_LOGO && !continuation ? 146 : 194;
            const maxW = right - x;
            const colegio = config.colegio.toUpperCase();
            setText([255, 255, 255], continuation ? 13 : 10, 'bold');
            fitFont(colegio, continuation ? 178 : maxW, continuation ? 13 : 10, 7);
            pdf.text(colegio, continuation ? 16 : x, continuation ? 12 : 14);
            if (continuation) {
                setText([255, 255, 255], 10, 'normal');
                pdf.text(`${meta.titulo} · continuación`, 16, 21);
            } else {
                const titulo = config.titulo.toUpperCase();
                setText([255, 255, 255], 19, 'bold');
                fitFont(titulo, maxW, 19, 11);
                pdf.text(titulo, x, 26);
                setText([255, 255, 255], 10, 'normal');
                fitFont(meta.titulo, maxW, 10, 7);
                pdf.text(meta.titulo, x, 34);
                fitFont(meta.linea, maxW, 9, 6.5);
                pdf.text(meta.linea, x, 42);
                drawOnpeSeal();
            }
            pdf.setTextColor(30, 41, 59);
        }

        // Sello de la ONPE: va siempre en todas las actas (la elección tiene su asistencia técnica)
        function drawOnpeSeal() {
            const logo = window.ONPE_LOGO;
            if (!logo) return;
            const cardX = 150, cardY = 6, cardW = 44, cardH = 36;
            pdf.setFillColor(255, 255, 255);
            pdf.roundedRect(cardX, cardY, cardW, cardH, 2.5, 2.5, 'F');
            const logoW = 30;
            const logoH = logoW * logo.height / logo.width;
            try {
                pdf.addImage(logo.data, 'JPEG', cardX + (cardW - logoW) / 2, cardY + 2, logoW, logoH);
            } catch (error) {
                return;
            }
            pdf.setDrawColor(...accent);
            pdf.setLineWidth(0.3);
            pdf.line(cardX + 5, cardY + 24, cardX + cardW - 5, cardY + 24);
            pdf.setLineWidth(0.2);
            setText(brand, 6.2, 'bold');
            pdf.text('CON ASISTENCIA TÉCNICA', cardX + cardW / 2, cardY + 28.5, { align: 'center' });
            pdf.text('DE LA ONPE', cardX + cardW / 2, cardY + 32, { align: 'center' });
        }

        function addPage() {
            pdf.addPage();
            drawHeader(true);
            ctx.y = 36;
        }

        function ensureSpace(height) {
            if (ctx.y + height > 272) addPage();
        }

        function drawSectionTitle(title) {
            ensureSpace(14);
            pdf.setFillColor(...tint(brand, 0.08));
            pdf.roundedRect(16, ctx.y, 178, 10, 2, 2, 'F');
            setText(brand, 11, 'bold');
            pdf.text(title, 21, ctx.y + 6.8);
            ctx.y += 15;
        }

        Object.assign(ctx, { setText, fitFont, addPage, ensureSpace, drawSectionTitle });

        drawHeader(false);
        await dibujar(ctx);

        // Pie de página
        const pages = pdf.internal.getNumberOfPages();
        const generado = new Date().toLocaleString('es-PE');
        for (let page = 1; page <= pages; page++) {
            pdf.setPage(page);
            pdf.setDrawColor(220, 227, 236);
            pdf.line(16, 283, 194, 283);
            setText([100, 116, 139], 8);
            const left = `${config.colegio} · ${config.titulo}`;
            fitFont(left, 150, 8, 6);
            pdf.text(left, 16, 288);
            setText([100, 116, 139], 8);
            pdf.text(`Página ${page} de ${pages}`, 194, 288, { align: 'right' });
            setText([148, 163, 184], 6.5);
            const codigo = meta.codigo ? `   ·   Código de verificación: ${meta.codigo.slice(0, 16).toUpperCase().match(/.{4}/g).join('-')}` : '';
            pdf.text(`Generado el ${generado} con el Sistema de votaciones escolares${codigo}`, 105, 292.5, { align: 'center' });
        }
        pdf.save(meta.archivo);
        return pdf;
    }

    // ====================================================================
    // RESULTADOS FINALES: ganador, resumen, orden de mérito y firmas en una sola hoja
    // ====================================================================
    // firmas: false → no dibuja las firmas aquí (el acta general las pone al final, después del detalle por mesa)
    function drawFinalResults(ctx, votes, opsIn, titulos, { firmas = true } = {}) {
        const { pdf, brand, setText, ensureSpace, drawSectionTitle } = ctx;
        const ops = unificar(opsIn);
        const count = o => Number(votes?.[o.id]) || 0;
        const lists = ops.filter(o => o.esLista).map(o => ({ ...o, votes: count(o) }))
            .sort((a, b) => b.votes - a.votes || a.id - b.id);
        // Empates: las listas con los mismos votos comparten puesto
        lists.forEach((l, i) => { l.rank = i > 0 && l.votes === lists[i - 1].votes ? lists[i - 1].rank : i + 1; });
        const others = ops.filter(o => !o.esLista).map(o => ({ ...o, votes: count(o) }));
        const valid = lists.reduce((s, l) => s + l.votes, 0);
        const emitted = valid + others.reduce((s, o) => s + o.votes, 0);
        const winners = lists.filter(l => l.rank === 1 && l.votes > 0);

        // Con pocas listas, diseño amplio; con muchas, compacto. Las filas se reparten el espacio libre.
        const BOTTOM = 280;
        const LAYOUTS = {
            full: { compact: false, title: 17, box: 42, boxGap: 6, stat: 22, statGap: 4, section: 15, head: 8, sep: 7, total: 8, totalGap: 3, note: 6, sign: 24 },
            compact: { compact: true, title: 13, box: 33, boxGap: 4, stat: 17, statGap: 4, section: 7, head: 7, sep: 6, total: 7, totalGap: 2.5, note: 5, sign: 21 }
        };
        const rowCount = Math.max(1, lists.length + others.length);
        const fixed = L => L.title + L.box + L.boxGap + L.stat + L.statGap + L.section + L.head +
            (others.length ? L.sep : 0) + L.total + L.totalGap + L.note + (firmas ? L.sign : 0);
        let L = LAYOUTS.full;
        let rowH = (BOTTOM - ctx.y - fixed(L)) / rowCount;
        if (rowH < 13) {
            L = LAYOUTS.compact;
            rowH = (BOTTOM - ctx.y - fixed(L)) / rowCount;
        }
        rowH = Math.min(15, Math.max(9, rowH));
        const c = L.compact;
        const partyRgb = U.hexToRgb;

        setText(brand, c ? 13 : 15, 'bold');
        pdf.text(titulos.titulo, 105, ctx.y + 4, { align: 'center' });
        setText([100, 116, 139], c ? 8 : 9);
        pdf.text(titulos.subtitulo, 105, ctx.y + (c ? 9 : 10), { align: 'center' });
        ctx.y += L.title;

        // ---- Recuadro de la lista ganadora ----
        const y0 = ctx.y, boxH = L.box;
        if (winners.length === 1) {
            const win = winners[0];
            const color = partyRgb(win.color);
            const second = lists.find(l => l.rank > 1);
            pdf.setFillColor(...tint(color, 0.08));
            pdf.setDrawColor(...color);
            pdf.setLineWidth(0.6);
            pdf.roundedRect(16, y0, 178, boxH, 3, 3, 'FD');
            pdf.setFillColor(...color);
            pdf.rect(16.3, y0 + 0.3, 5, boxH - 0.6, 'F');

            const medalR = c ? 7.5 : 9;
            pdf.setFillColor(...MEDAL[1]);
            pdf.circle(36, y0 + boxH / 2, medalR, 'F');
            setText([255, 255, 255], c ? 14 : 17, 'bold');
            pdf.text('1°', 36, y0 + boxH / 2 + (c ? 1.6 : 2.2), { align: 'center' });
            setText([255, 255, 255], c ? 5 : 5.5, 'bold');
            pdf.text('PUESTO', 36, y0 + boxH / 2 + (c ? 5 : 6), { align: 'center' });

            const textX = c ? 48 : 50;
            setText([161, 98, 7], c ? 8 : 9, 'bold');
            pdf.text('LISTA GANADORA', textX, y0 + (c ? 7.5 : 10));
            const nameSize = c ? 14 : 16;
            const lineH = nameSize * 0.3528 * 1.15;
            setText(color, nameSize, 'bold');
            const nameLines = pdf.splitTextToSize(win.nombre, 92).slice(0, 2);
            const nameY = y0 + (c ? 14.5 : 18);
            pdf.text(nameLines, textX, nameY);
            setText([55, 65, 81], c ? 9 : 10, 'bold');
            pdf.text(win.etiqueta.toUpperCase(), textX, nameY + (nameLines.length - 1) * lineH + (c ? 5 : 6));
            if (second) {
                setText([100, 116, 139], c ? 7.5 : 8.5);
                const diff = win.votes - second.votes;
                pdf.text(`Ventaja sobre el 2° puesto: ${diff} voto${diff === 1 ? '' : 's'}`, textX, y0 + boxH - (c ? 3.5 : 5));
            }
            setText(color, c ? 22 : 26, 'bold');
            pdf.text(String(win.votes), 188, y0 + (c ? 14 : 19), { align: 'right' });
            setText([100, 116, 139], c ? 7 : 8, 'bold');
            pdf.text('VOTOS', 188, y0 + (c ? 18.5 : 24.5), { align: 'right' });
            setText([30, 41, 59], c ? 9 : 10, 'bold');
            pdf.text(`${pct(win.votes, valid)} de los votos válidos`, 188, y0 + (c ? 24.5 : 32), { align: 'right' });
            setText([100, 116, 139], c ? 7.5 : 8);
            pdf.text(`${pct(win.votes, emitted)} de los votos emitidos`, 188, y0 + (c ? 29 : 37), { align: 'right' });
        } else {
            const tie = winners.length > 1;
            pdf.setFillColor(tie ? 255 : 248, tie ? 251 : 250, tie ? 235 : 252);
            pdf.setDrawColor(...(tie ? MEDAL[1] : [203, 213, 225]));
            pdf.setLineWidth(0.6);
            pdf.roundedRect(16, y0, 178, boxH, 3, 3, 'FD');
            setText(tie ? [161, 98, 7] : [100, 116, 139], c ? 8 : 9, 'bold');
            pdf.text(tie ? 'RESULTADO' : 'SIN RESULTADO', 105, y0 + (c ? 8 : 11), { align: 'center' });
            setText(brand, c ? 15 : 17, 'bold');
            pdf.text(tie ? 'EMPATE EN EL PRIMER PUESTO' : 'No se registraron votos para las listas', 105, y0 + (c ? 16 : 21), { align: 'center' });
            if (tie) {
                const maxLines = c ? 1 : 2;
                const joined = winners.map(w => w.nombre).join('  ·  ');
                let size = 10;
                let names;
                do {
                    setText([55, 65, 81], size, 'bold');
                    names = pdf.splitTextToSize(joined, 166);
                    size -= 0.5;
                } while (names.length > maxLines && size >= 6.5);
                pdf.text(names.slice(0, maxLines), 105, y0 + (c ? 23 : 29), { align: 'center' });
                setText([100, 116, 139], c ? 7.5 : 8.5);
                pdf.text(`${winners[0].votes} votos cada una · ${pct(winners[0].votes, valid)} de los votos válidos`, 105, y0 + boxH - (c ? 3.5 : 4), { align: 'center' });
            }
        }
        pdf.setLineWidth(0.2);
        ctx.y += boxH + L.boxGap;

        // ---- Resumen de votos ----
        const stats = [
            { label: 'VOTOS EMITIDOS', value: emitted, note: 'Total de la elección', rgb: brand },
            { label: 'VOTOS VÁLIDOS', value: valid, note: `${pct(valid, emitted)} de emitidos`, rgb: VALIDOS_RGB },
            ...others.map(o => ({ label: o.nombre.toUpperCase(), value: o.votes, note: `${pct(o.votes, emitted)} de emitidos`, rgb: partyRgb(o.color) }))
        ];
        const gap = 4;
        const statW = (178 - gap * (stats.length - 1)) / stats.length;
        stats.forEach((stat, index) => {
            const x = 16 + index * (statW + gap);
            pdf.setFillColor(255, 255, 255);
            pdf.setDrawColor(220, 227, 236);
            pdf.roundedRect(x, ctx.y, statW, L.stat, 2, 2, 'FD');
            pdf.setFillColor(...stat.rgb);
            pdf.rect(x + 0.2, ctx.y + 0.2, statW - 0.4, 1.6, 'F');
            setText([100, 116, 139], c ? 6.5 : 7, 'bold');
            pdf.text(stat.label, x + statW / 2, ctx.y + (c ? 5.8 : 7), { align: 'center' });
            setText(stat.rgb, c ? 13 : 16, 'bold');
            pdf.text(String(stat.value), x + statW / 2, ctx.y + (c ? 11.6 : 15), { align: 'center' });
            setText([100, 116, 139], c ? 6.5 : 7);
            pdf.text(stat.note, x + statW / 2, ctx.y + (c ? 15 : 19.5), { align: 'center' });
        });
        ctx.y += L.stat + L.statGap;

        // ---- Orden de mérito ----
        if (c) {
            pdf.setFillColor(...brand);
            pdf.rect(16, ctx.y + 0.8, 1.2, 4.2, 'F');
            setText(brand, 10, 'bold');
            pdf.text('ORDEN DE MÉRITO', 19.5, ctx.y + 4.4);
            ctx.y += L.section;
        } else {
            drawSectionTitle('ORDEN DE MÉRITO');
        }
        const COL = { rank: 25, name: 40, votes: 142, valid: 167, emitted: 191 };
        const headBase = ctx.y + L.head * 0.66;
        pdf.setFillColor(...brand);
        pdf.rect(16, ctx.y, 178, L.head, 'F');
        setText([255, 255, 255], c ? 7 : 7.5, 'bold');
        pdf.text('PUESTO', COL.rank, headBase, { align: 'center' });
        pdf.text('LISTA', COL.name, headBase);
        pdf.text('VOTOS', COL.votes, headBase, { align: 'right' });
        pdf.text('% VÁLIDOS', COL.valid, headBase, { align: 'right' });
        pdf.text('% EMITIDOS', COL.emitted, headBase, { align: 'right' });
        ctx.y += L.head;

        const tight = rowH < 13;
        function drawRow(item, index, isList) {
            ensureSpace(rowH);
            const y = ctx.y;
            const color = partyRgb(item.color);
            const highlight = isList && item.rank === 1 && item.votes > 0;
            if (highlight) pdf.setFillColor(...tint(MEDAL[1], 0.1));
            else pdf.setFillColor(...(index % 2 ? [248, 250, 252] : [255, 255, 255]));
            pdf.rect(16, y, 178, rowH, 'F');
            pdf.setDrawColor(226, 232, 240);
            pdf.line(16, y + rowH, 194, y + rowH);

            const mid = y + rowH / 2;
            if (isList) {
                const r = Math.min(5, rowH * 0.36);
                const size = r >= 4.5 ? 10 : 8.5;
                pdf.setFillColor(...(MEDAL[item.rank] || [148, 163, 184]));
                pdf.circle(COL.rank, mid, r, 'F');
                setText([255, 255, 255], size, 'bold');
                pdf.text(`${item.rank}°`, COL.rank, mid + size * 0.125, { align: 'center' });
            } else {
                setText([148, 163, 184], 11, 'bold');
                pdf.text('—', COL.rank, mid + 1.4, { align: 'center' });
            }
            pdf.setFillColor(...color);
            pdf.rect(COL.name - 4, y + rowH * 0.2, 1.6, rowH * 0.6, 'F');
            setText(isList ? [15, 23, 42] : [71, 85, 105], tight ? 9 : 10, 'bold');
            pdf.text(pdf.splitTextToSize(item.nombre, 92)[0], COL.name, y + rowH * 0.4);
            setText([100, 116, 139], tight ? 6.8 : 7.5);
            pdf.text(isList ? item.etiqueta.toUpperCase() : 'No se asigna a ninguna lista', COL.name, y + rowH * 0.65);

            const share = isList ? (valid ? item.votes / valid : 0) : (emitted ? item.votes / emitted : 0);
            const barY = y + rowH * 0.75;
            const barH = Math.max(1.1, 1.6 * rowH / 15);
            pdf.setFillColor(235, 239, 244);
            pdf.rect(COL.name, barY, 80, barH, 'F');
            if (share > 0) {
                pdf.setFillColor(...color);
                pdf.rect(COL.name, barY, 80 * share, barH, 'F');
            }
            setText([15, 23, 42], tight ? 11 : 12, 'bold');
            pdf.text(String(item.votes), COL.votes, mid + 1.5, { align: 'right' });
            setText(isList ? color : [148, 163, 184], tight ? 9 : 10, 'bold');
            pdf.text(isList ? pct(item.votes, valid) : '—', COL.valid, mid + 1.3, { align: 'right' });
            setText([71, 85, 105], tight ? 9 : 10);
            pdf.text(pct(item.votes, emitted), COL.emitted, mid + 1.3, { align: 'right' });
            ctx.y += rowH;
        }

        lists.forEach((l, i) => drawRow(l, i, true));
        if (others.length) {
            ensureSpace(L.sep);
            pdf.setFillColor(241, 245, 249);
            pdf.rect(16, ctx.y, 178, L.sep, 'F');
            setText([100, 116, 139], c ? 7 : 7.5, 'bold');
            pdf.text('OTROS VOTOS (NO COMPITEN POR UN PUESTO)', COL.name, ctx.y + L.sep * 0.68);
            ctx.y += L.sep;
            others.forEach((o, i) => drawRow(o, i, false));
        }

        const totalBase = ctx.y + L.total * 0.67;
        pdf.setFillColor(...brand);
        pdf.rect(16, ctx.y, 178, L.total, 'F');
        setText([255, 255, 255], c ? 8 : 8.5, 'bold');
        pdf.text('TOTAL DE VOTOS EMITIDOS', COL.name, totalBase);
        pdf.text(String(emitted), COL.votes, totalBase, { align: 'right' });
        pdf.text(valid ? '100.0%' : '—', COL.valid, totalBase, { align: 'right' });
        pdf.text(emitted ? '100.0%' : '—', COL.emitted, totalBase, { align: 'right' });
        ctx.y += L.total + L.totalGap;

        setText([100, 116, 139], c ? 7 : 7.5, 'italic');
        pdf.text('% válidos: sobre los votos obtenidos por las listas. % emitidos: sobre el total de votos, incluidos los votos en blanco y viciados.', 16, ctx.y + 2);
        ctx.y += L.note;

        if (firmas) drawFirmas(ctx, L.sign);
    }

    // ---- Firmas del comité electoral (siempre al final del documento) ----
    function drawFirmas(ctx, alto = 24) {
        const { pdf, config, setText, addPage } = ctx;
        if (ctx.y + alto > 281) addPage();
        const signers = [
            { name: config.comite.presidente, role: 'Presidente(a) · Comité Electoral' },
            { name: config.comite.secretario, role: 'Secretario(a) · Comité Electoral' },
            { name: config.comite.vocal, role: 'Vocal · Comité Electoral' }
        ];
        pdf.setDrawColor(100, 116, 139);
        pdf.setLineWidth(0.3);
        signers.forEach((signer, index) => {
            const cx = 45 + index * 60;
            const y = ctx.y;
            pdf.line(cx - 25, y + alto - 9, cx + 25, y + alto - 9);
            const name = (signer.name || '').toUpperCase();
            let size = 8.5;
            setText([30, 41, 59], size, 'bold');
            while (name && pdf.getTextWidth(name) > 54 && size > 6) {
                size -= 0.25;
                pdf.setFontSize(size);
            }
            if (name) pdf.text(name, cx, y + alto - 4.5, { align: 'center' });
            setText([100, 116, 139], 7);
            pdf.text(signer.role, cx, y + alto - 1, { align: 'center' });
        });
        pdf.setLineWidth(0.2);
        ctx.y += alto + 2;
    }

    // Tarjeta compacta de una votación (historial)
    function drawResultsCard(ctx, votes, total, title, subtitle, opsIn) {
        const { pdf, brand, setText, ensureSpace } = ctx;
        const ops = unificar(opsIn);
        ensureSpace(36 + ops.length * 5);
        const y = ctx.y;
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(220, 227, 236);
        pdf.roundedRect(16, y, 178, 31, 2, 2, 'FD');
        setText(brand, 10, 'bold');
        pdf.text(title, 21, y + 7);
        setText([100, 116, 139], 8);
        pdf.text(subtitle, 21, y + 12);
        setText(brand, 15, 'bold');
        pdf.text(String(total), 162, y + 8, { align: 'right' });
        setText([100, 116, 139], 7);
        pdf.text('VOTOS', 162, y + 13, { align: 'right' });

        const barY = y + 20, barWidth = 162;
        pdf.setFillColor(235, 239, 244);
        pdf.roundedRect(21, barY, barWidth, 4, 2, 2, 'F');
        let barX = 21;
        ops.forEach(o => {
            const n = Number(votes?.[o.id]) || 0;
            if (total > 0 && n > 0) {
                const width = barWidth * n / total;
                pdf.setFillColor(...U.hexToRgb(o.color));
                pdf.rect(barX, barY, width, 4, 'F');
                barX += width;
            }
        });
        ctx.y += 36;
        ops.forEach(o => {
            const n = Number(votes?.[o.id]) || 0;
            const rgb = U.hexToRgb(o.color);
            pdf.setFillColor(...rgb);
            pdf.circle(23, ctx.y - 1, 1.5, 'F');
            setText([55, 65, 81], 8.5);
            pdf.text(o.nombre, 28, ctx.y);
            setText([55, 65, 81], 8.5, 'bold');
            pdf.text(U.votos(n), 160, ctx.y, { align: 'right' });
            setText(rgb, 8.5, 'bold');
            pdf.text(`${total ? (n / total * 100).toFixed(1) : '0.0'}%`, 190, ctx.y, { align: 'right' });
            ctx.y += 5;
        });
        ctx.y += 3;
    }

    // ====================================================================
    // DOCUMENTOS
    // ====================================================================
    const anio = config => (config.fecha || '').slice(0, 4) || String(new Date().getFullYear());

    function actaMesa(config, mesa) {
        const acta = SE.store.crearActa(config, mesa);
        const ops = SE.store.opciones(config);
        return documento(config, {
            titulo: `Acta de resultados · ${acta.mesa.nombre}`,
            linea: `Apertura: ${U.formatHora(mesa.apertura)}   ·   Cierre: ${U.formatHora(mesa.cierre)}   ·   ${U.votos(acta.total)}`,
            codigo: acta.codigo,
            archivo: `Acta_${U.slug(acta.mesa.nombre)}_${anio(config)}.pdf`
        }, ctx => {
            drawFinalResults(ctx, mesa.votos, ops, {
                titulo: 'ACTA DE RESULTADOS DE LA MESA',
                subtitulo: [acta.mesa.nombre, config.periodo, 'Orden de mérito por votos obtenidos'].filter(Boolean).join(' · ')
            });
        });
    }

    // actas: [{ acta, verificada }] (solo se suman las verificadas)
    function actaGeneral(config, actas) {
        const validas = actas.filter(a => a.verificada).map(a => a.acta);
        const suma = {};
        validas.forEach(a => Object.keys(a.votos).forEach(id => { suma[id] = (suma[id] || 0) + a.votos[id]; }));
        const ops = SE.store.opciones(config);
        const total = SE.store.totalVotos(suma);
        return documento(config, {
            titulo: 'Acta general de resultados',
            linea: `${validas.length} mesa${validas.length === 1 ? '' : 's'} consolidada${validas.length === 1 ? '' : 's'}   ·   ${U.votos(total)} emitidos`,
            archivo: `Acta_General_${U.slug(config.colegio)}_${anio(config)}.pdf`
        }, ctx => {
            const { pdf, brand, setText, addPage, drawSectionTitle, ensureSpace } = ctx;
            drawFinalResults(ctx, suma, ops, {
                titulo: 'ACTA GENERAL DE RESULTADOS',
                subtitulo: [config.periodo, `${validas.length} mesa(s)`, 'Orden de mérito por votos obtenidos'].filter(Boolean).join(' · ')
            }, { firmas: false });

            addPage();
            drawSectionTitle('DETALLE POR MESA');
            const blanco = 3, viciado = 4;
            // Cada tipo de voto con su color (los mismos de las tarjetas de la hoja 1)
            const colorDe = id => U.hexToRgb(U.legibleOnWhiteText((ops.find(o => o.id === id) || {}).color || '#64748b'));
            const NUM = [
                { t: 'EMITIDOS', x: 140, rgb: brand, valor: v => v.emit },
                { t: 'VÁLIDOS', x: 158, rgb: VALIDOS_RGB, valor: v => v.emit - v.blanco - v.viciado },
                { t: 'BLANCO', x: 175, rgb: colorDe(blanco), valor: v => v.blanco },
                { t: 'VICIADO', x: 192, rgb: colorDe(viciado), valor: v => v.viciado }
            ];
            const cuenta = votos => ({ emit: SE.store.totalVotos(votos), blanco: votos[blanco] || 0, viciado: votos[viciado] || 0 });

            // Encabezado: texto blanco y, debajo de cada columna de votos, una franja de su color
            pdf.setFillColor(...brand);
            pdf.rect(16, ctx.y, 178, 8, 'F');
            setText([255, 255, 255], 7.5, 'bold');
            [{ t: 'MESA', x: 18 }, { t: 'APERTURA', x: 62 }, { t: 'CIERRE', x: 93 }].forEach(col => pdf.text(col.t, col.x, ctx.y + 5.4));
            NUM.forEach(col => {
                pdf.text(col.t, col.x, ctx.y + 5.4, { align: 'right' });
                pdf.setFillColor(...col.rgb);
                pdf.rect(col.x - 15.5, ctx.y + 8, 16.5, 1.8, 'F');
            });
            ctx.y += 9.8;

            actas.forEach((item, index) => {
                ensureSpace(11);
                const a = item.acta;
                const v = cuenta(a.votos);
                pdf.setFillColor(...(index % 2 ? [248, 250, 252] : [255, 255, 255]));
                pdf.rect(16, ctx.y, 178, 11, 'F');
                setText([15, 23, 42], 8.5, 'bold');
                pdf.text(pdf.splitTextToSize(a.mesa.nombre, 42)[0], 18, ctx.y + 4.6);
                setText(item.verificada ? [22, 101, 52] : [185, 28, 28], 6.5, 'bold');
                pdf.text(item.verificada ? 'VERIFICADA · SE SUMA' : 'NO VERIFICADA · NO SE SUMA', 18, ctx.y + 8.6);
                setText([71, 85, 105], 7.5);
                pdf.text(U.formatHora(a.apertura), 62, ctx.y + 6.5);
                pdf.text(U.formatHora(a.cierre), 93, ctx.y + 6.5);
                NUM.forEach(col => {
                    setText(col.rgb, 10, 'bold');
                    pdf.text(String(col.valor(v)), col.x, ctx.y + 6.8, { align: 'right' });
                });
                ctx.y += 11;
            });

            // Total: cada cifra en una pastilla blanca con el color de su voto
            pdf.setFillColor(...brand);
            pdf.rect(16, ctx.y, 178, 10, 'F');
            setText([255, 255, 255], 8, 'bold');
            pdf.text('TOTAL SUMADO (MESAS VERIFICADAS)', 18, ctx.y + 6.3);
            const vt = cuenta(suma);
            NUM.forEach(col => {
                pdf.setFillColor(255, 255, 255);
                pdf.roundedRect(col.x - 14, ctx.y + 1.8, 15.5, 6.4, 1.6, 1.6, 'F');
                setText(col.rgb, 10, 'bold');
                pdf.text(String(col.valor(vt)), col.x, ctx.y + 6.6, { align: 'right' });
            });
            ctx.y += 15;
            setText([100, 116, 139], 7.5, 'italic');
            const nota = pdf.splitTextToSize('Cada acta de mesa lleva un código de verificación calculado con la configuración de esta elección. ' +
                'Una mesa «no verificada» tiene un acta alterada, incompleta o con un conteo que no coincide con su registro de votos: ' +
                'no se suma y el comité debe revisarla con el acta impresa y firmada de esa mesa.', 178);
            pdf.text(nota, 16, ctx.y);
            ctx.y += nota.length * 3.4 + 14;

            // Las firmas cierran el acta general: van después del detalle por mesa
            drawFirmas(ctx, 30);
        });
    }

    function historialDia(config, registros, etiquetaDia, dia) {
        return documento(config, {
            titulo: `Historial de votaciones · ${etiquetaDia}`,
            linea: `${registros.length} votación(es) archivada(s)`,
            archivo: `Historial_${anio(config)}_${dia || 'dia'}.pdf`
        }, ctx => {
            const { pdf, brand, setText, drawSectionTitle } = ctx;
            const totalDia = registros.reduce((s, r) => s + (Number(r.totalVotes) || 0), 0);
            pdf.setFillColor(...tint(brand, 0.08));
            pdf.roundedRect(16, ctx.y, 178, 20, 3, 3, 'F');
            setText(brand, 9, 'bold');
            pdf.text('VOTOS ARCHIVADOS EN ESTE DÍA', 22, ctx.y + 7);
            setText(brand, 18, 'bold');
            pdf.text(String(totalDia), 22, ctx.y + 16);
            const w = pdf.getTextWidth(String(totalDia));
            setText([100, 116, 139], 8);
            pdf.text(`TOTAL DE VOTOS · ${registros.length} VOTACIÓN(ES)`, 22 + w + 4, ctx.y + 15);
            ctx.y += 27;
            drawSectionTitle(`HISTORIAL ARCHIVADO · ${etiquetaDia.toUpperCase()}`);
            registros.forEach((r, i) => {
                const ops = r.listas.length ? r.listas : SE.store.resumenOpciones(SE.store.opciones(config));
                drawResultsCard(ctx, r.votes, r.totalVotes, `Votación archivada ${registros.length - i}`,
                    `${new Date(r.date).toLocaleString('es-PE')}   |   Mesa: ${r.pcName}`, ops);
            });
        });
    }

    SE.acta = { actaMesa, actaGeneral, historialDia, cargarImagen, cargarJsPDF };
})();

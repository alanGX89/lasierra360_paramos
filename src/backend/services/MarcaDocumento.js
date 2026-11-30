/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MARCA DE LOS DOCUMENTOS — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Lo que llevan todos los PDF del sistema, para que se vean iguales:
 *
 *   cabecera()  · recuadro de control (estilo ISO 9001): logo de Río Verde |
 *                 título del documento | código, revisión y vigencia del formato
 *   pie()       · "Generado con LaSierra360" (el sistema, discreto) y "Página X de Y"
 *
 * El logo de Río Verde es la marca de la empresa: va siempre sobre fondo claro
 * (sobre verde oscuro se pierde) y a 12 mm de alto o más; en espacios chicos va
 * solo el símbolo. Los códigos de cada formato están en config/documentos.js.
 */
'use strict';

const path = require('path');
const fs = require('fs');
const { EMPRESA, formato: formatoDe } = require('../config/documentos');

const IMG = path.join(__dirname, '../../../public/assets/images');
const LOGO = path.join(IMG, 'rio-verde-logo.png');           // 701 × 175, fondo transparente
const SIMBOLO = path.join(IMG, 'rio-verde-simbolo.png');     // solo el círculo
const ICONO_SISTEMA = path.join(IMG, 'lasierra360-icono.png');
const PROPORCION_LOGO = 701 / 175;

const GRIS = '#6b7280';
const LINEA = '#9ca3af';
const VERDE = '#0f3a12';

const existe = (f) => { try { return fs.existsSync(f); } catch (_) { return false; } };
const fechaCorta = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : null);

/**
 * Recuadro de control del documento. Devuelve la "y" donde termina.
 * o: { x, y, ancho, alto?, formato: 'OA' | {...}, titulo?, subtitulo? }
 */
function cabecera(doc, o) {
    const f = typeof o.formato === 'string' ? formatoDe(o.formato) : (o.formato || formatoDe(''));
    const x = o.x, y = o.y, ancho = o.ancho, alto = o.alto || 56;
    const anchoLogo = Math.min(175, ancho * 0.25);
    const anchoControl = Math.min(150, ancho * 0.24);
    const anchoMedio = ancho - anchoLogo - anchoControl;

    doc.save();
    doc.lineWidth(0.7).strokeColor(LINEA);
    doc.rect(x, y, ancho, alto).stroke();
    doc.moveTo(x + anchoLogo, y).lineTo(x + anchoLogo, y + alto).stroke();
    doc.moveTo(x + anchoLogo + anchoMedio, y).lineTo(x + anchoLogo + anchoMedio, y + alto).stroke();

    // Logo: el de Río Verde, salvo que el documento traiga el de otro dueño (o.logoPath)
    const logo = o.logoPath && existe(o.logoPath) ? o.logoPath : (existe(LOGO) ? LOGO : null);
    if (logo) {
        const proporcion = logo === LOGO ? PROPORCION_LOGO : 1;
        const w = Math.min(anchoLogo - 16, (alto - 12) * proporcion);
        const h = w / proporcion;
        try { doc.image(logo, x + (anchoLogo - w) / 2, y + (alto - h) / 2, { fit: [w, h], align: 'center', valign: 'center' }); }
        catch (_) { doc.font('Helvetica-Bold').fontSize(12).fillColor(VERDE).text(EMPRESA.nombre, x, y + alto / 2 - 6, { width: anchoLogo, align: 'center' }); }
    } else {
        doc.font('Helvetica-Bold').fontSize(12).fillColor(VERDE).text(EMPRESA.nombre, x, y + alto / 2 - 6, { width: anchoLogo, align: 'center' });
    }

    // Título y subtítulo
    const titulo = o.titulo || f.titulo || '';
    const mx = x + anchoLogo + 8, mw = anchoMedio - 16;
    doc.font('Helvetica-Bold').fontSize(alto >= 56 ? 13 : 11.5);
    const hTitulo = doc.heightOfString(titulo.toUpperCase(), { width: mw, align: 'center' });
    doc.font('Helvetica').fontSize(9);
    const hSub = o.subtitulo ? doc.heightOfString(o.subtitulo, { width: mw, align: 'center' }) + 2 : 0;
    let ty = y + (alto - hTitulo - hSub) / 2;
    doc.font('Helvetica-Bold').fontSize(alto >= 56 ? 13 : 11.5).fillColor(VERDE).text(titulo.toUpperCase(), mx, ty, { width: mw, align: 'center' });
    if (o.subtitulo) doc.font('Helvetica').fontSize(9).fillColor('#1f2937').text(o.subtitulo, mx, ty + hTitulo + 2, { width: mw, align: 'center' });

    // Control del formato: solo el código (antes también llevaba revisión y vigencia)
    const cx = x + anchoLogo + anchoMedio;
    const filas = [
        ['Código', f.codigo || 'en trámite']
    ];
    const hf = alto / filas.length;
    filas.forEach(([etq, val], i) => {
        const fy = y + i * hf;
        if (i) doc.moveTo(cx, fy).lineTo(x + ancho, fy).lineWidth(0.4).strokeColor(LINEA).stroke();
        doc.font('Helvetica').fontSize(7).fillColor(GRIS).text(etq + ':', cx + 6, fy + hf / 2 - 4, { width: 58, lineBreak: false });
        doc.font('Helvetica-Bold').fontSize(7.8).fillColor(f.codigo || i ? '#111827' : '#b45309')
            .text(val, cx + 62, fy + hf / 2 - 4.5, { width: anchoControl - 66, lineBreak: false, ellipsis: true });
    });
    doc.restore();
    doc.x = x;
    doc.y = y + alto;
    return y + alto;
}

/**
 * Pie de página: el sistema que lo generó (discreto) y el número de página.
 * o: { x, ancho, y, texto?, pagina?, total? }
 */
function pie(doc, o) {
    const { x, ancho, y } = o;
    doc.save();
    doc.moveTo(x, y - 5).lineTo(x + ancho, y - 5).lineWidth(0.4).strokeColor('#d1d5db').stroke();
    let tx = x;
    if (existe(ICONO_SISTEMA)) { doc.image(ICONO_SISTEMA, x, y - 1.5, { width: 9, height: 9 }); tx = x + 12; }
    doc.font('Helvetica').fontSize(7).fillColor(GRIS)
        .text('Generado con ', tx, y, { continued: true, lineBreak: false })
        .font('Helvetica-Bold').fillColor('#374151').text('LaSierra', { continued: true, lineBreak: false })
        .fillColor('#5a9e00').text('360', { continued: true, lineBreak: false })
        .font('Helvetica').fillColor(GRIS).text(o.texto ? '  ·  ' + o.texto : '', { lineBreak: false });
    if (o.pagina) {
        doc.font('Helvetica').fontSize(7.5).fillColor(GRIS)
            .text(`Página ${o.pagina}${o.total ? ' de ' + o.total : ''}`, x + ancho * 0.7, y, { width: ancho * 0.3, align: 'right', lineBreak: false });
    }
    doc.restore();
}

/** Pone el pie en todas las páginas de un documento creado con bufferPages: true */
function piesEnTodas(doc, o) {
    const rango = doc.bufferedPageRange();
    for (let i = 0; i < rango.count; i++) {
        doc.switchToPage(rango.start + i);
        const margenAbajo = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;   // el pie va dentro del margen: sin esto pdfkit abre otra página
        pie(doc, { ...o, y: o.y != null ? o.y : doc.page.height - margenAbajo / 2 - 6, pagina: i + 1, total: rango.count });
        doc.page.margins.bottom = margenAbajo;
    }
}

module.exports = { LOGO, SIMBOLO, ICONO_SISTEMA, PROPORCION_LOGO, EMPRESA, cabecera, pie, piesEnTodas };

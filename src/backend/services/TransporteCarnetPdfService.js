/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CARNET DE TRANSPORTE AUTORIZADO (PDF) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Tamaño 128 × 81 mm (un carnet de 85,6 × 54 mm agrandado 1,5 veces, para que se
 * vean bien las fotos y se lea desde la garita):
 *   Frente  · foto y datos del chofer, empresa, código y vigencia
 *   Dorso   · fotos del camión enteras (frente y costado), placa, datos y QR para verificar
 *
 *   carnet(aut, urlVerificar)        → PDF de 2 páginas tamaño carnet (para mandar por WhatsApp)
 *   hoja(auts, urlVerificar)         → A4 horizontal, 2 carnets por hoja (frente y dorso lado a
 *                                       lado, para recortar, doblar y plastificar)
 * Se dibuja en medidas de tarjeta (ANCHO × ALTO) y se agranda con ESCALA.
 * Las fotos tienen que ser JPG o PNG (lo que acepta pdfkit).
 */
'use strict';

const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const Marca = require('./MarcaDocumento');

const MM = 72 / 25.4;
const ANCHO = 85.6 * MM;          // 242,6 pt
const ALTO = 54 * MM;             // 153 pt
const ESCALA = 1.5;               // tamaño impreso: 128,4 × 81 mm
const VERDE = '#0f3a12';
const LIMA = '#80c500';
const GRIS = '#475569';

const RAIZ = path.join(__dirname, '../../..');

const fechaCorta = (f) => {
    if (!f) return '—';
    const s = f instanceof Date ? f.toISOString().slice(0, 10) : String(f).slice(0, 10);
    return s.split('-').reverse().join('/');
};

/** Ruta en disco de una foto guardada como /public/uploads/... (null si no existe) */
function rutaFoto(url) {
    if (!url) return null;
    const p = path.join(RAIZ, url.replace(/^\/+/, ''));
    return fs.existsSync(p) && /\.(jpe?g|png)$/i.test(p) ? p : null;
}

function estadoTexto(a) {
    return { vigente: 'VIGENTE', vencida: 'VENCIDA', suspendida: 'SUSPENDIDA', por_iniciar: 'AÚN NO VIGENTE' }[a.situacion] || 'VIGENTE';
}

function iniciales(nombre) {
    return String(nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
}

/** Frente del carnet con su esquina en (x, y) */
function frente(doc, a, x, y) {
    doc.save();
    // Borde y fondo
    doc.roundedRect(x, y, ANCHO, ALTO, 8).fill('#ffffff');
    doc.roundedRect(x, y, ANCHO, ALTO, 8).lineWidth(0.6).strokeColor('#cbd5e1').stroke();
    // Banda superior: el logo de Río Verde va sobre fondo claro (sobre verde oscuro se pierde)
    doc.save().roundedRect(x, y, ANCHO, ALTO, 8).clip();
    doc.rect(x, y, ANCHO, 3).fill(VERDE);
    doc.rect(x, y + 34, ANCHO, 2.5).fill(LIMA);
    doc.restore();
    if (fs.existsSync(Marca.LOGO)) doc.image(Marca.LOGO, x + 8, y + 7, { height: 24, width: 24 * Marca.PROPORCION_LOGO });
    doc.font('Helvetica-Bold').fontSize(6.6).fillColor(VERDE).text('TRANSPORTE AUTORIZADO', x + 112, y + 10, { width: ANCHO - 120, align: 'right' });
    doc.font('Helvetica').fontSize(6).fillColor(GRIS).text(`COSECHA ${a.campania || ''}`.trim(), x + 112, y + 20, { width: ANCHO - 120, align: 'right' });

    // Foto del chofer
    const fx = x + 9, fy = y + 43, fw = 54, fh = 66;
    const foto = rutaFoto(a.chofer_foto);
    doc.save().roundedRect(fx, fy, fw, fh, 4).clip();
    if (foto) doc.image(foto, fx, fy, { cover: [fw, fh], align: 'center', valign: 'center' });
    else {
        doc.rect(fx, fy, fw, fh).fill('#e2e8f0');
        doc.font('Helvetica-Bold').fontSize(18).fillColor('#94a3b8').text(iniciales(a.chofer_nombre), fx, fy + 24, { width: fw, align: 'center' });
    }
    doc.restore();
    doc.roundedRect(fx, fy, fw, fh, 4).lineWidth(0.8).strokeColor(LIMA).stroke();

    // Datos del chofer
    const tx = x + 71, tw = ANCHO - 80;
    doc.font('Helvetica').fontSize(5.4).fillColor(GRIS).text('CHOFER', tx, y + 44);
    doc.font('Helvetica-Bold').fontSize(8.6).fillColor('#0f172a').text(a.chofer_nombre || '', tx, y + 51, { width: tw, height: 22, ellipsis: true });
    let ty = doc.y + 2;
    const fila = (etq, val) => {
        doc.font('Helvetica').fontSize(5.4).fillColor(GRIS).text(etq, tx, ty, { continued: true })
            .font('Helvetica-Bold').fontSize(6.6).fillColor('#0f172a').text('  ' + (val || '—'));
        ty = doc.y + 1.5;
    };
    fila('C.I.', a.chofer_ci);
    fila('CEL.', a.chofer_celular);
    fila('EMPRESA', a.empresa_nombre);
    fila('PLACA', a.placa);

    // Pie: código y vigencia
    const py = y + ALTO - 30;
    doc.moveTo(x + 9, py).lineTo(x + ANCHO - 9, py).lineWidth(0.4).strokeColor('#e2e8f0').stroke();
    doc.font('Helvetica').fontSize(5.2).fillColor(GRIS).text('CÓDIGO', x + 9, py + 5);
    doc.font('Helvetica-Bold').fontSize(10).fillColor(VERDE).text(a.codigo, x + 9, py + 12);
    const color = a.situacion === 'vigente' ? '#15803d' : '#b91c1c';
    doc.font('Helvetica').fontSize(5.2).fillColor(GRIS).text('VIGENCIA', x + 110, py + 5, { width: ANCHO - 119, align: 'right' });
    doc.font('Helvetica-Bold').fontSize(7).fillColor('#0f172a').text(`${fechaCorta(a.desde)} al ${fechaCorta(a.hasta)}`, x + 100, py + 12, { width: ANCHO - 109, align: 'right' });
    doc.font('Helvetica-Bold').fontSize(5.6).fillColor(color).text(estadoTexto(a), x + 100, py + 21, { width: ANCHO - 109, align: 'right' });
    doc.restore();
}

/** Dorso del carnet con su esquina en (x, y) */
async function dorso(doc, a, x, y, urlVerificar) {
    doc.save();
    doc.roundedRect(x, y, ANCHO, ALTO, 8).fill('#ffffff');
    doc.roundedRect(x, y, ANCHO, ALTO, 8).lineWidth(0.6).strokeColor('#cbd5e1').stroke();

    // Fotos del camión enteras, sin recortar: una sola ocupa todo el ancho; con frente y costado, una al lado de la otra
    const FOTO_H = 98;
    const fotos = [rutaFoto(a.foto_frente), rutaFoto(a.foto_lateral)].filter(Boolean);
    doc.save().roundedRect(x, y, ANCHO, ALTO, 8).clip();
    doc.rect(x, y, ANCHO, FOTO_H).fill('#1e293b');
    if (fotos.length) {
        const ancho = (ANCHO - 4 * (fotos.length + 1)) / fotos.length;
        fotos.forEach((foto, i) => {
            try {
                doc.image(foto, x + 4 + i * (ancho + 4), y + 4, { fit: [ancho, FOTO_H - 8], align: 'center', valign: 'center' });
            } catch (_) { /* foto dañada: queda el fondo */ }
        });
    } else {
        doc.font('Helvetica').fontSize(7).fillColor('#94a3b8').text('Sin foto del camión', x, y + FOTO_H / 2 - 4, { width: ANCHO, align: 'center' });
    }
    doc.restore();
    doc.rect(x, y + FOTO_H, ANCHO, 2.5).fill(LIMA);

    // Placa como una chapa
    const px = x + 8, py = y + FOTO_H + 8;
    doc.roundedRect(px, py, 92, 22, 3).lineWidth(1.1).fillAndStroke('#ffffff', '#0f172a');
    doc.rect(px, py, 92, 5).fill('#1d4ed8');
    doc.font('Helvetica-Bold').fontSize(3.8).fillColor('#ffffff').text('BOLIVIA', px, py + 0.9, { width: 92, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a').text(a.placa || '', px, py + 7.5, { width: 92, align: 'center' });

    // Datos del camión, al lado de la placa
    const QR = 38;
    const dx = px + 98, dw = x + ANCHO - QR - 14 - dx;
    const linea = [a.marca, a.modelo, a.color].filter(Boolean).join(' · ');
    doc.font('Helvetica-Bold').fontSize(6.2).fillColor('#0f172a').text(linea || '—', dx, py + 1, { width: dw, height: 15, ellipsis: true });
    const extra = [a.tipo_camion, a.capacidad_tn ? `${Number(a.capacidad_tn)} t` : null, a.empresa_nombre].filter(Boolean).join(' · ');
    if (extra) doc.font('Helvetica').fontSize(5.2).fillColor(GRIS).text(extra, dx, doc.y + 1, { width: dw, height: 13, ellipsis: true });
    doc.font('Helvetica').fontSize(4.6).fillColor(GRIS).text('Válido solo con el C.I. del chofer y para el camión de esta placa.', px, y + ALTO - 13, { width: ANCHO - QR - 30 });
    doc.font('Helvetica').fontSize(3.8).fillColor('#9ca3af').text('Emitido con LaSierra360', px, y + ALTO - 7, { width: ANCHO - QR - 30, lineBreak: false });

    // QR para verificar
    const qr = await QRCode.toBuffer(urlVerificar, { margin: 0, width: 220, errorCorrectionLevel: 'M', color: { dark: '#0f172a', light: '#ffffff' } });
    const qx = x + ANCHO - QR - 8, qy = y + FOTO_H + 6;
    doc.image(qr, qx, qy, { width: QR, height: QR });
    doc.font('Helvetica-Bold').fontSize(3.6).fillColor(VERDE).text('ESCANEA PARA VERIFICAR', qx - 6, qy + QR + 2, { width: QR + 12, align: 'center', lineBreak: false });
    doc.restore();
}

/** Dibuja una cara (frente o dorso) agrandada a ESCALA, con su esquina en (x, y) de la página */
async function cara(doc, dibujar, a, x, y, ...extra) {
    doc.save();
    doc.translate(x, y).scale(ESCALA);
    await dibujar(doc, a, 0, 0, ...extra);
    doc.restore();
}

class TransporteCarnetPdfService {
    /** Un carnet: página 1 frente, página 2 dorso, a tamaño tarjeta */
    static async carnet(a, urlVerificar) {
        const pagina = [ANCHO * ESCALA, ALTO * ESCALA];
        const doc = new PDFDocument({ size: pagina, margin: 0, info: { Title: `Carnet ${a.codigo} — ${a.chofer_nombre}`, Author: 'Río Verde', Creator: 'ERP LaSierra360' } });
        const partes = [];
        doc.on('data', c => partes.push(c));
        const fin = new Promise(r => doc.on('end', r));
        await cara(doc, frente, a, 0, 0);
        doc.addPage({ size: pagina, margin: 0 });
        await cara(doc, dorso, a, 0, 0, urlVerificar(a));
        doc.end();
        await fin;
        return Buffer.concat(partes);
    }

    /** Hoja A4 horizontal para imprimir: 2 carnets por hoja (frente | dorso), con línea de doblez */
    static async hoja(auts, urlVerificar) {
        const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, info: { Title: 'Carnets de transporte autorizado — Río Verde', Author: 'Río Verde', Creator: 'ERP LaSierra360' } });
        const partes = [];
        doc.on('data', c => partes.push(c));
        const fin = new Promise(r => doc.on('end', r));
        const POR_HOJA = 2, W = ANCHO * ESCALA, H = ALTO * ESCALA, SEP = 14;
        const x1 = (841.89 - 2 * W - SEP) / 2, x2 = x1 + W + SEP;
        for (let i = 0; i < auts.length; i++) {
            if (i > 0 && i % POR_HOJA === 0) doc.addPage({ size: 'A4', layout: 'landscape', margin: 0 });
            if (i % POR_HOJA === 0) {
                if (fs.existsSync(Marca.LOGO)) doc.image(Marca.LOGO, x1, 14, { height: 30, width: 30 * Marca.PROPORCION_LOGO });
                doc.font('Helvetica-Bold').fontSize(10).fillColor(VERDE).text('Carnets de transporte autorizado', x1 + 135, 18);
                doc.font('Helvetica').fontSize(7.5).fillColor(GRIS)
                    .text('Recortar por el borde, doblar por la línea punteada (frente y dorso) y plastificar.', x1 + 135, 32);
            }
            const y = 56 + (i % POR_HOJA) * (H + 22);
            await cara(doc, frente, auts[i], x1, y);
            await cara(doc, dorso, auts[i], x2, y, urlVerificar(auts[i]));
            // Línea de doblez entre frente y dorso
            doc.moveTo(x1 + W + SEP / 2, y - 4).lineTo(x1 + W + SEP / 2, y + H + 4).dash(2, { space: 2 }).lineWidth(0.4).strokeColor('#94a3b8').stroke().undash();
        }
        doc.end();
        await fin;
        return Buffer.concat(partes);
    }
}

module.exports = TransporteCarnetPdfService;

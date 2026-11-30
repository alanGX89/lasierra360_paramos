/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: GENERACIÓN DE PDF - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Motor de generación de PDFs para: OA, NS, DEV, DA.
 *
 * Principios de diseño:
 * - Sin iconos de Font Awesome ni emoji en el cuerpo del PDF
 * - Marca de agua por ejemplar (ORIGINAL / COPIA N°X)
 * - QR firmado con HMAC para verificación de autenticidad
 * - Hash SHA-256 del buffer almacenado en pdf_generaciones
 * - Snapshot JSON de los datos al momento de generación
 *
 * Flujo por cada generación:
 *   1. Consultar BD → saber qué número de ejemplar corresponde
 *   2. Generar PDF con ese número en la marca de agua
 *   3. Calcular hash SHA-256 del buffer resultante
 *   4. Insertar UNA sola fila en pdf_generaciones
 *
 * Dependencias:
 *   npm install pdfkit qrcode bwip-js
 *
 * @version 1.1.0
 */

'use strict';

const PDFDocument = require('pdfkit');
const QRCode      = require('qrcode');
const bwipjs      = require('bwip-js');
const crypto      = require('crypto');
const db          = require('../config/database');
const Marca       = require('./MarcaDocumento');

// ─── Constantes de diseño ────────────────────────────────────────────────────

const MARGEN        = 50;
const ANCHO_PAGINA  = 595.28;
const ALTO_PAGINA   = 841.89;
const ANCHO_UTIL    = ANCHO_PAGINA - MARGEN * 2;
const COLOR_TITULO  = '#1a472a';
const COLOR_TEXTO   = '#111111';
const DOMINIO_BASE  = process.env.APP_URL || 'https://erp.lasierra360.com';
const PDF_SECRET    = process.env.PDF_HMAC_SECRET || 'lasierra360-pdf-key-2026';

// ─── Helpers estáticos ───────────────────────────────────────────────────────

function _sha256(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

function _shortId() {
    return crypto.randomBytes(4).toString('hex');
}

function _firmarQR(numero) {
    const ts = Math.floor(Date.now() / 1000);
    const sig = crypto
        .createHmac('sha256', PDF_SECRET)
        .update(`${numero}:${ts}`)
        .digest('hex')
        .substring(0, 16);
    return { ts, sig };
}

function _formatFecha(val) {
    if (!val) return '—';
    try {
        const soloFecha = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (soloFecha) return `${soloFecha[3]}/${soloFecha[2]}/${soloFecha[1]}`;
        return new Date(val).toLocaleDateString('es-ES', {
            day: '2-digit', month: '2-digit', year: 'numeric'
        });
    } catch { return String(val); }
}

function _str(val) {
    if (val === null || val === undefined || val === '') return '—';
    return String(val);
}

// ─── Clase principal ─────────────────────────────────────────────────────────

class PdfService {

    // =========================================================================
    // PASO 1 — Obtener número de ejemplar SIN insertar en BD
    // =========================================================================

    async _obtenerSiguienteEjemplar(tipo, docId) {
        let numeroEjemplar = 1;
        try {
            const r = await db.query(
                `SELECT COALESCE(MAX(numero_ejemplar), 0) + 1 AS siguiente
                 FROM pdf_generaciones
                 WHERE tipo_documento = $1 AND documento_id = $2`,
                [tipo, docId]
            );
            numeroEjemplar = parseInt(r.rows[0]?.siguiente || 1);
        } catch (_e) { /* tabla no existe aún */ }
        return { numeroEjemplar, shortId: _shortId() };
    }

    // =========================================================================
    // PASO 3 — Insertar una sola fila con el hash real del buffer
    // =========================================================================

    async _insertarRegistro(tipo, docId, numero, buffer, snapshot, numeroEjemplar, shortId, usuarioId, usuarioNombre, ip) {
        const hash = _sha256(buffer);
        try {
            await db.query(
                `INSERT INTO pdf_generaciones
                 (tipo_documento, documento_id, numero_documento, hash_sha256, snapshot_datos,
                  generacion_num, numero_ejemplar, id_ejemplar, usuario_id, usuario_nombre,
                  ip_address, generado_en)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())`,
                [
                    tipo, docId, numero, hash,
                    JSON.stringify(snapshot),
                    numeroEjemplar, numeroEjemplar, shortId,
                    usuarioId || null, usuarioNombre || 'sistema', ip || null
                ]
            );
        } catch (_e) { /* silencioso si la tabla no existe aún */ }
    }

    // =========================================================================
    // MÉTODOS PÚBLICOS — uno por tipo de documento
    // =========================================================================

    async generarOA(oa, usuarioId, usuarioNombre, ip) {
        // Paso 1: determinar número de ejemplar
        const { numeroEjemplar, shortId } = await this._obtenerSiguienteEjemplar('OA', oa.id);
        const snapshot = { ...oa, _generado_en: new Date().toISOString() };

        // Paso 2: generar PDF con ese número en la marca de agua
        const buffer = await this._buildPdf(async (doc) => {
            this._watermark(doc, numeroEjemplar, usuarioNombre, shortId);
            await this._encabezado(doc, 'OA', oa.numero_orden);

            this._seccion(doc, 'Datos de la Orden');
            this._fila(doc, 'Campana', oa.campania || oa.campana);
            this._fila(doc, 'Cultivo', oa.cultivo);
            this._fila(doc, 'Fecha de ejecucion', _formatFecha(oa.fecha_ejecucion));
            this._fila(doc, 'Encargado Agronomo', oa.tecnico || oa.tecnico_nombre);
            if (oa.auxiliar_nombre) this._fila(doc, 'Auxiliar asignado', oa.auxiliar_nombre);
            this._fila(doc, 'Area total', oa.area_total ? `${oa.area_total} ha` : '—');
            this._fila(doc, 'Estado', _str(oa.estado).toUpperCase());

            if (oa.lotes?.length) {
                this._seccion(doc, 'Lotes a tratar');
                this._tabla(doc,
                    ['Lote / Bloque', 'Hectareas', 'Operador asignado'],
                    [220, 100, 175],
                    oa.lotes.map(l => [l.lote || l.nombre, l.hectareas, l.operador_asignado || '—'])
                );
            }

            if (oa.productos?.length) {
                this._seccion(doc, 'Productos y dosis autorizadas');
                this._tabla(doc,
                    ['Producto', 'Dosis', 'Unidad', 'Total'],
                    [180, 70, 80, 165],
                    oa.productos.map(p => [
                        p.nombre || p.producto_nombre,
                        p.dosis,
                        p.unidad || p.unidad_medida,
                        p.cantidad_total
                    ])
                );
            }

            if (oa.observaciones) {
                this._seccion(doc, 'Observaciones');
                doc.fontSize(9).font('Helvetica').fillColor(COLOR_TEXTO)
                   .text(oa.observaciones, { width: ANCHO_UTIL });
                doc.moveDown(0.5);
            }

            this._firmas(doc, ['Encargado Agronomo', 'Gerente (Aprueba)']);
            await this._footer(doc, oa.numero_orden);
        });

        // Paso 3: registrar en BD (una sola vez, con hash real)
        await this._insertarRegistro('OA', oa.id, oa.numero_orden, buffer, snapshot,
            numeroEjemplar, shortId, usuarioId, usuarioNombre, ip);

        return buffer;
    }

    async generarNS(ns, usuarioId, usuarioNombre, ip) {
        const { numeroEjemplar, shortId } = await this._obtenerSiguienteEjemplar('NS', ns.id);
        const snapshot = { ...ns, _generado_en: new Date().toISOString() };

        const buffer = await this._buildPdf(async (doc) => {
            this._watermark(doc, numeroEjemplar, usuarioNombre, shortId);
            await this._encabezado(doc, 'NS', ns.numero_ns);

            this._seccion(doc, 'Correlacion con Orden de Aplicacion');
            this._fila(doc, 'N° OA correlativa', ns.numero_oa);
            this._fila(doc, 'Fecha de emision', _formatFecha(ns.fecha_emision));
            this._fila(doc, 'Fecha de despacho', _formatFecha(ns.fecha_despacho));
            this._fila(doc, 'Fecha de entrega', _formatFecha(ns.fecha_entrega));
            this._fila(doc, 'Despachado por', ns.despachado_por);
            this._fila(doc, 'Recibido por', ns.recibido_por);
            this._fila(doc, 'Estado', _str(ns.estado).toUpperCase());

            if (ns.items?.length) {
                this._seccion(doc, 'Productos entregados');
                this._tabla(doc,
                    ['Producto', 'Cant. solicitada', 'Cant. entregada', 'Unidad'],
                    [185, 100, 100, 110],
                    ns.items.map(i => [
                        i.producto_nombre || i.nombre,
                        i.cantidad_solicitada,
                        i.cantidad_entregada ?? i.cantidad,
                        i.unidad || i.unidad_medida
                    ])
                );
            }

            if (ns.observaciones) {
                this._seccion(doc, 'Observaciones');
                doc.fontSize(9).font('Helvetica').fillColor(COLOR_TEXTO)
                   .text(ns.observaciones, { width: ANCHO_UTIL });
                doc.moveDown(0.5);
            }

            this._firmas(doc, ['Administrativa (Despacha)', 'Encargado / Auxiliar (Recibe)']);
            await this._footer(doc, ns.numero_ns);
        });

        await this._insertarRegistro('NS', ns.id, ns.numero_ns, buffer, snapshot,
            numeroEjemplar, shortId, usuarioId, usuarioNombre, ip);

        return buffer;
    }

    async generarDEV(dev, usuarioId, usuarioNombre, ip) {
        const { numeroEjemplar, shortId } = await this._obtenerSiguienteEjemplar('DEV', dev.id);
        const snapshot = { ...dev, _generado_en: new Date().toISOString() };

        const buffer = await this._buildPdf(async (doc) => {
            this._watermark(doc, numeroEjemplar, usuarioNombre, shortId);
            await this._encabezado(doc, 'DEV', dev.numero_dev);

            this._seccion(doc, 'Correlacion documental');
            this._fila(doc, 'N° OA correlativa', dev.numero_oa);
            this._fila(doc, 'N° NS correlativa', dev.numero_ns);
            this._fila(doc, 'Fecha de devolucion', _formatFecha(dev.fecha_devolucion || dev.created_at));
            this._fila(doc, 'Devuelto por', dev.devuelto_por || dev.tecnico_nombre);
            this._fila(doc, 'Recibido por', dev.recibido_por || dev.aprobado_por);
            this._fila(doc, 'Motivo', dev.motivo);
            this._fila(doc, 'Estado', _str(dev.estado).toUpperCase());

            const items = dev.items || dev.productos || [];
            if (items.length) {
                this._seccion(doc, 'Productos devueltos');
                this._tabla(doc,
                    ['Producto', 'Cantidad devuelta', 'Unidad', 'Condicion'],
                    [185, 110, 80, 120],
                    items.map(i => [
                        i.producto_nombre || i.nombre,
                        i.cantidad_devuelta ?? i.cantidad,
                        i.unidad || i.unidad_medida,
                        i.condicion || '—'
                    ])
                );
            }

            if (dev.observaciones) {
                this._seccion(doc, 'Observaciones');
                doc.fontSize(9).font('Helvetica').fillColor(COLOR_TEXTO)
                   .text(dev.observaciones, { width: ANCHO_UTIL });
                doc.moveDown(0.5);
            }

            this._firmas(doc, ['Encargado / Auxiliar (Devuelve)', 'Administrativa (Aprueba)']);
            await this._footer(doc, dev.numero_dev);
        });

        await this._insertarRegistro('DEV', dev.id, dev.numero_dev, buffer, snapshot,
            numeroEjemplar, shortId, usuarioId, usuarioNombre, ip);

        return buffer;
    }

    async generarDA(da, usuarioId, usuarioNombre, ip) {
        const { numeroEjemplar, shortId } = await this._obtenerSiguienteEjemplar('DA', da.id);
        const snapshot = { ...da, _generado_en: new Date().toISOString() };

        const buffer = await this._buildPdf(async (doc) => {
            this._watermark(doc, numeroEjemplar, usuarioNombre, shortId);
            await this._encabezado(doc, 'DA', da.numero_da);

            this._seccion(doc, 'Correlacion documental');
            this._fila(doc, 'N° OA correlativa', da.numero_oa);
            this._fila(doc, 'N° NS correlativa', da.numero_ns);
            if (da.numero_dev) this._fila(doc, 'N° DEV correlativa', da.numero_dev);
            this._fila(doc, 'Fecha de aplicacion', _formatFecha(da.fecha_aplicacion));
            this._fila(doc, 'Ejecutado por', da.ejecutado_por);
            this._fila(doc, 'Lotes aplicados', da.lotes_aplicados);
            this._fila(doc, 'Area aplicada', da.area_aplicada ? `${da.area_aplicada} ha` : '—');
            this._fila(doc, 'Estado', _str(da.estado).toUpperCase());

            if (da.condiciones_climaticas) {
                this._seccion(doc, 'Condiciones climaticas');
                this._fila(doc, 'Descripcion', da.condiciones_climaticas);
                if (da.temperatura) this._fila(doc, 'Temperatura', `${da.temperatura} °C`);
                if (da.humedad)     this._fila(doc, 'Humedad', `${da.humedad} %`);
            }

            const productos = da.productos_aplicados || da.productos || [];
            if (productos.length) {
                this._seccion(doc, 'Productos utilizados — Neto aplicado');
                this._tabla(doc,
                    ['Producto', 'Entregado', 'Devuelto', 'Neto usado', 'Unidad'],
                    [165, 75, 75, 80, 100],
                    productos.map(p => [
                        p.producto_nombre || p.nombre,
                        p.cantidad_entregada ?? p.cantidad,
                        p.cantidad_devuelta ?? 0,
                        p.cantidad_neta ?? (p.cantidad_entregada ?? p.cantidad),
                        p.unidad || p.unidad_medida
                    ])
                );
            }

            if (da.observaciones) {
                this._seccion(doc, 'Observaciones');
                doc.fontSize(9).font('Helvetica').fillColor(COLOR_TEXTO)
                   .text(da.observaciones, { width: ANCHO_UTIL });
                doc.moveDown(0.5);
            }
            if (da.incidencias) {
                this._seccion(doc, 'Incidencias en campo');
                doc.fontSize(9).font('Helvetica').fillColor(COLOR_TEXTO)
                   .text(da.incidencias, { width: ANCHO_UTIL });
                doc.moveDown(0.5);
            }

            this._firmas(doc, ['Encargado / Auxiliar (Ejecuta)', 'Gerente (Cierra ciclo)']);
            await this._footer(doc, da.numero_da);
        });

        await this._insertarRegistro('DA', da.id, da.numero_da, buffer, snapshot,
            numeroEjemplar, shortId, usuarioId, usuarioNombre, ip);

        return buffer;
    }

    // =========================================================================
    // HELPERS DE CONSTRUCCIÓN DEL PDF
    // =========================================================================

    _buildPdf(builder) {
        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({
                size: 'A4',
                margin: MARGEN,
                bufferPages: true,
                info: {
                    Producer: 'ERP LaSierra360',
                    Creator:  'ERP LaSierra360 — Sistema Agricola'
                }
            });
            const chunks = [];
            doc.on('data', c => chunks.push(c));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);
            builder(doc)
                .then(() => {
                    Marca.piesEnTodas(doc, { x: MARGEN, ancho: ANCHO_UTIL, y: ALTO_PAGINA - 26, texto: 'Hacienda Río Verde' });
                    doc.end();
                })
                .catch(err => { try { doc.end(); } catch (_) {} reject(err); });
        });
    }

    // ── Marca de agua diagonal ───────────────────────────────────────────────

    _watermark(doc, numeroEjemplar, nombreUsuario, shortId) {
        const cx = ANCHO_PAGINA / 2;
        const cy = ALTO_PAGINA / 2;
        const label = numeroEjemplar === 1 ? 'ORIGINAL' : `COPIA N°${numeroEjemplar}`;
        const fecha = new Date().toLocaleDateString('es-ES', {
            day: '2-digit', month: '2-digit', year: 'numeric'
        });
        const hora = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        const linea2 = `Ejemplar ${numeroEjemplar}  |  ${nombreUsuario || 'Usuario'}  |  ${fecha} ${hora}`;
        const linea3 = `ID: ${shortId}`;

        doc.save();
        doc.rotate(-45, { origin: [cx, cy] });
        doc.opacity(0.09).fillColor('#2a2a2a');
        doc.fontSize(48).font('Helvetica-Bold')
           .text(label, 0, cy - 70, { width: ANCHO_PAGINA, align: 'center' });
        doc.fontSize(12).font('Helvetica')
           .text(linea2, 0, cy - 5, { width: ANCHO_PAGINA, align: 'center' });
        doc.fontSize(10)
           .text(linea3, 0, cy + 18, { width: ANCHO_PAGINA, align: 'center' });
        doc.restore();
        doc.opacity(1.0).fillColor(COLOR_TEXTO);
    }

    // ── Encabezado ───────────────────────────────────────────────────────────

    /** Recuadro de control con el logo de Río Verde, el título y el código del formato (config/documentos.js) */
    async _encabezado(doc, formato, numero) {
        const y = Marca.cabecera(doc, { x: MARGEN, y: MARGEN - 14, ancho: ANCHO_UTIL, formato, subtitulo: `N° ${numero}` });
        doc.x = MARGEN;
        doc.y = y + 14;
        doc.fillColor(COLOR_TEXTO);
    }

    // ── Sección ──────────────────────────────────────────────────────────────

    _seccion(doc, titulo) {
        doc.moveDown(0.4);
        doc.fontSize(9.5).font('Helvetica-Bold').fillColor(COLOR_TITULO)
           .text(titulo.toUpperCase(), MARGEN, doc.y, { width: ANCHO_UTIL });

        const y = doc.y + 2;
        doc.moveTo(MARGEN, y).lineTo(ANCHO_PAGINA - MARGEN, y)
           .lineWidth(0.4).strokeColor(COLOR_TITULO).stroke();

        doc.moveDown(0.3);
        doc.font('Helvetica').fillColor(COLOR_TEXTO);
    }

    // ── Fila clave-valor ─────────────────────────────────────────────────────

    _fila(doc, etiqueta, valor) {
        const yActual = doc.y;
        doc.fontSize(9).font('Helvetica-Bold').fillColor(COLOR_TEXTO)
           .text(`${etiqueta}:`, MARGEN, yActual, { width: 160 });

        doc.fontSize(9).font('Helvetica')
           .text(_str(valor), MARGEN + 165, yActual, { width: ANCHO_UTIL - 165 });

        doc.moveDown(0.2);
    }

    // ── Tabla ────────────────────────────────────────────────────────────────

    _tabla(doc, cabeceras, anchos, filas) {
        const yInicio = doc.y + 2;
        const altoCabecera = 16;

        doc.rect(MARGEN, yInicio, ANCHO_UTIL, altoCabecera).fill('#e8f4ea');

        doc.fillColor(COLOR_TITULO).fontSize(8).font('Helvetica-Bold');
        let xActual = MARGEN + 4;
        cabeceras.forEach((c, i) => {
            doc.text(c, xActual, yInicio + 4, { width: anchos[i] - 4, align: 'left' });
            xActual += anchos[i];
        });

        let yFila = yInicio + altoCabecera;

        filas.forEach((fila, idx) => {
            const altoFila = 14;

            if (idx % 2 === 1) {
                doc.rect(MARGEN, yFila, ANCHO_UTIL, altoFila).fill('#f8fdf8');
            }

            doc.fillColor(COLOR_TEXTO).fontSize(8).font('Helvetica');
            xActual = MARGEN + 4;
            fila.forEach((celda, i) => {
                doc.text(_str(celda), xActual, yFila + 3, { width: anchos[i] - 6, align: 'left' });
                xActual += anchos[i];
            });
            yFila += altoFila;
        });

        doc.rect(MARGEN, yInicio, ANCHO_UTIL, yFila - yInicio)
           .lineWidth(0.5).strokeColor('#2e7d32').stroke();

        doc.y = yFila + 4;
        doc.fillColor(COLOR_TEXTO);
    }

    // ── Bloques de firma ─────────────────────────────────────────────────────

    _firmas(doc, roles) {
        if (doc.y > ALTO_PAGINA - 160) doc.addPage();

        doc.moveDown(2);
        const anchoFirma = 180;
        const separacion = 55;
        const xBase      = MARGEN + 10;

        roles.forEach((rol, i) => {
            const x = xBase + i * (anchoFirma + separacion);
            const y = doc.y;
            doc.moveTo(x, y).lineTo(x + anchoFirma, y)
               .lineWidth(0.8).strokeColor('#555555').stroke();
            doc.fontSize(8).font('Helvetica').fillColor('#444444')
               .text(rol, x, y + 4, { width: anchoFirma, align: 'center' });
        });

        doc.moveDown(2);
        doc.fillColor(COLOR_TEXTO);
    }

    // ── Footer: QR firmado + barcode Code128 ─────────────────────────────────

    async _footer(doc, numero) {
        const yFooter = ALTO_PAGINA - 115;
        const xQR     = ANCHO_PAGINA - MARGEN - 75;
        const xBC     = MARGEN;

        doc.moveTo(MARGEN, yFooter - 8)
           .lineTo(ANCHO_PAGINA - MARGEN, yFooter - 8)
           .lineWidth(0.4).strokeColor('#aaaaaa').stroke();

        // QR con firma HMAC
        try {
            const { ts, sig } = _firmarQR(numero);
            const url = `${DOMINIO_BASE}/trazabilidad/${encodeURIComponent(numero)}?t=${ts}&sig=${sig}`;
            const qrBuffer = await QRCode.toBuffer(url, { type: 'png', width: 80, margin: 1 });
            doc.image(qrBuffer, xQR, yFooter, { width: 65 });
            doc.fontSize(6.5).font('Helvetica').fillColor('#666666')
               .text('Escanear para trazabilidad', xQR - 5, yFooter + 68, {
                   width: 75, align: 'center'
               });
        } catch (_e) {
            doc.fontSize(8).fillColor('#999999').text('[QR]', xQR + 20, yFooter + 30);
        }

        // Barcode Code128 con bwip-js (sin dependencias nativas)
        try {
            const bcBuffer = await bwipjs.toBuffer({
                bcid:        'code128',
                text:        numero,
                scale:       2,
                height:      10,
                includetext: true,
                textxalign:  'center',
                textfont:    'Helvetica',
                textsize:    8
            });
            doc.image(bcBuffer, xBC, yFooter + 5, { width: 170 });
        } catch (_e) {
            doc.fontSize(9).font('Helvetica-Bold').fillColor('#333333')
               .text(numero, xBC, yFooter + 20, { width: 170, align: 'center' });
        }

        doc.fontSize(7.5).font('Helvetica').fillColor('#555555')
           .text(`Documento: ${numero}`, xBC, yFooter + 58, { width: 220 });
        doc.fontSize(6.5).fillColor('#888888')
           .text(`Generado: ${new Date().toLocaleString('es-ES')}`, xBC, yFooter + 70, { width: 220 });
    }
}

module.exports = new PdfService();

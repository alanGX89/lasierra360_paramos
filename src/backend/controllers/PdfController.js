/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: GENERACIÓN DE PDF - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones de descarga de PDF para OA, NS, DEV y DA.
 * Verifica el estado requerido antes de generar.
 * Delega la generación a PdfService.
 *
 * Endpoints:
 *   GET /api/pdf/oa/:id
 *   GET /api/pdf/ns/:id
 *   GET /api/pdf/dev/:id
 *   GET /api/pdf/da/:id
 *
 * @version 1.0.0
 */

'use strict';

const PdfService = require('../services/PdfService');
const db         = require('../config/database');

const ESTADOS_VALIDOS = {
    OA:  ['aprobada', 'ejecutada', 'completada'],
    NS:  ['entregada'],
    DEV: ['aprobada'],
    DA:  ['registrado', 'validado', 'pendiente_aprobacion', 'completado', 'aprobado']
};

class PdfController {
    constructor(ordenService, nsService, devService, daService) {
        this.ordenService = ordenService;
        this.nsService    = nsService;
        this.devService   = devService;
        this.daService    = daService;

        this.descargarOA  = this.descargarOA.bind(this);
        this.descargarNS  = this.descargarNS.bind(this);
        this.descargarDEV = this.descargarDEV.bind(this);
        this.descargarDA  = this.descargarDA.bind(this);
        this.trazabilidad = this.trazabilidad.bind(this);
    }

    // ─── OA ──────────────────────────────────────────────────────────────────

    async descargarOA(req, res) {
        try {
            const { id } = req.params;
            const orden = await this.ordenService.obtenerPorId(parseInt(id));

            if (!orden) {
                return res.status(404).json({ error: 'OA no encontrada' });
            }

            const oa = orden.toJSON ? orden.toJSON() : orden;

            if (!ESTADOS_VALIDOS.OA.includes(oa.estado)) {
                return res.status(400).json({
                    error: `La OA debe estar aprobada para generar PDF. Estado actual: ${oa.estado}`
                });
            }

            const uid      = req.session?.userId;
            const username = req.session?.username;
            const buffer = await PdfService.generarOA(oa, uid, username, req.ip);

            this._enviarPdf(res, buffer, `OA-${oa.numero_orden}.pdf`);
        } catch (err) {
            console.error('PdfController.descargarOA:', err.message);
            res.status(500).json({ error: 'Error al generar PDF de OA' });
        }
    }

    // ─── NS ──────────────────────────────────────────────────────────────────

    async descargarNS(req, res) {
        try {
            const { id } = req.params;
            const ns = await this.nsService.obtenerPorId(parseInt(id));

            if (!ns) {
                return res.status(404).json({ error: 'NS no encontrada' });
            }

            const data = ns.toJSON ? ns.toJSON() : ns;

            if (!ESTADOS_VALIDOS.NS.includes(data.estado)) {
                return res.status(400).json({
                    error: `La NS debe estar entregada para generar PDF. Estado actual: ${data.estado}`
                });
            }

            const uid      = req.session?.userId;
            const username = req.session?.username;
            const buffer = await PdfService.generarNS(data, uid, username, req.ip);

            this._enviarPdf(res, buffer, `NS-${data.numero_ns}.pdf`);
        } catch (err) {
            console.error('PdfController.descargarNS:', err.message);
            res.status(500).json({ error: 'Error al generar PDF de NS' });
        }
    }

    // ─── DEV ─────────────────────────────────────────────────────────────────

    async descargarDEV(req, res) {
        try {
            const { id } = req.params;
            const dev = await this.devService.obtenerPorId(parseInt(id));

            if (!dev) {
                return res.status(404).json({ error: 'Devolución no encontrada' });
            }

            const data = dev.toJSON ? dev.toJSON() : dev;

            if (!ESTADOS_VALIDOS.DEV.includes(data.estado)) {
                return res.status(400).json({
                    error: `La devolución debe estar aprobada para generar PDF. Estado actual: ${data.estado}`
                });
            }

            const uid      = req.session?.userId;
            const username = req.session?.username;
            const buffer = await PdfService.generarDEV(data, uid, username, req.ip);

            this._enviarPdf(res, buffer, `DEV-${data.numero_dev}.pdf`);
        } catch (err) {
            console.error('PdfController.descargarDEV:', err.message);
            res.status(500).json({ error: 'Error al generar PDF de DEV' });
        }
    }

    // ─── DA ──────────────────────────────────────────────────────────────────

    async descargarDA(req, res) {
        try {
            const { id } = req.params;
            const da = await this.daService.obtenerPorId(parseInt(id));

            if (!da) {
                return res.status(404).json({ error: 'Descargo no encontrado' });
            }

            const data = da.toJSON ? da.toJSON() : da;

            if (!ESTADOS_VALIDOS.DA.includes(data.estado)) {
                return res.status(400).json({
                    error: `El descargo debe estar registrado para generar PDF. Estado actual: ${data.estado}`
                });
            }

            const uid      = req.session?.userId;
            const username = req.session?.username;
            const buffer = await PdfService.generarDA(data, uid, username, req.ip);

            this._enviarPdf(res, buffer, `DA-${data.numero_da}.pdf`);
        } catch (err) {
            console.error('PdfController.descargarDA:', err.message);
            res.status(500).json({ error: 'Error al generar PDF de DA' });
        }
    }

    // ─── Vista de trazabilidad (para el QR) ──────────────────────────────────

    async trazabilidad(req, res) {
        try {
            const { numero } = req.params;
            const { sig, t } = req.query;

            // Verificar HMAC del QR
            const sigValida = this._verificarFirmaQR(numero, t, sig);

            // Buscar flujo completo
            const flujoResult = await db.query(`
                SELECT
                    o.id            AS oa_id,
                    o.numero_orden  AS oa_numero,
                    o.estado        AS oa_estado,
                    o.fecha_aprobacion AS oa_fecha,
                    o.tecnico_nombre   AS oa_tecnico,

                    ns.id           AS ns_id,
                    ns.numero_ns    AS ns_numero,
                    ns.estado       AS ns_estado,
                    ns.fecha_entrega AS ns_fecha,

                    dev.id          AS dev_id,
                    dev.numero_dev  AS dev_numero,
                    dev.estado      AS dev_estado,

                    da.id           AS da_id,
                    da.numero_da    AS da_numero,
                    da.estado       AS da_estado

                FROM ordenes o
                LEFT JOIN notas_salida ns  ON ns.orden_aplicacion_id = o.id
                LEFT JOIN devoluciones dev ON dev.orden_aplicacion_id = o.id
                LEFT JOIN descargos_agroquimicos da ON da.orden_aplicacion_id = o.id
                WHERE o.numero_orden = $1
                LIMIT 1
            `, [numero]);

            if (!flujoResult.rows.length) {
                return res.status(404).json({ error: 'Documento no encontrado' });
            }

            // Historial de PDFs generados para este ciclo
            const histResult = await db.query(`
                SELECT tipo_documento, numero_ejemplar, usuario_nombre, ip_address,
                       generado_en, id_ejemplar
                FROM pdf_generaciones
                WHERE numero_documento LIKE $1
                   OR numero_documento LIKE $2
                   OR numero_documento LIKE $3
                   OR numero_documento LIKE $4
                ORDER BY generado_en DESC
            `, [
                `%${numero}%`,
                `%${flujoResult.rows[0].ns_numero || '_NONE_'}%`,
                `%${flujoResult.rows[0].dev_numero || '_NONE_'}%`,
                `%${flujoResult.rows[0].da_numero || '_NONE_'}%`
            ]);

            const fila = flujoResult.rows[0];

            return res.json({
                qr_valido: sigValida,
                oa: {
                    numero:  fila.oa_numero,
                    estado:  fila.oa_estado,
                    fecha:   fila.oa_fecha,
                    tecnico: fila.oa_tecnico
                },
                ns:  fila.ns_id  ? { numero: fila.ns_numero,  estado: fila.ns_estado,  fecha: fila.ns_fecha } : null,
                dev: fila.dev_id ? { numero: fila.dev_numero, estado: fila.dev_estado } : null,
                da:  fila.da_id  ? { numero: fila.da_numero,  estado: fila.da_estado  } : null,
                ciclo_completo: !!(fila.ns_id && fila.da_id),
                historial_pdf: histResult.rows.map(r => ({
                    tipo:        r.tipo_documento,
                    ejemplar:    r.numero_ejemplar,
                    usuario:     r.usuario_nombre,
                    ip:          r.ip_address,
                    fecha:       r.generado_en,
                    id_ejemplar: r.id_ejemplar
                }))
            });

        } catch (err) {
            console.error('PdfController.trazabilidad:', err.message);
            res.status(500).json({ error: 'Error al obtener trazabilidad' });
        }
    }

    // ─── Helpers privados ─────────────────────────────────────────────────────

    _enviarPdf(res, buffer, filename) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
        res.setHeader('Content-Length', buffer.length);
        res.send(buffer);
    }

    _verificarFirmaQR(numero, ts, sig) {
        if (!ts || !sig) return false;
        try {
            const PDF_SECRET = process.env.PDF_HMAC_SECRET || 'lasierra360-pdf-key-2026';
            const esperada = require('crypto')
                .createHmac('sha256', PDF_SECRET)
                .update(`${numero}:${ts}`)
                .digest('hex')
                .substring(0, 16);
            const ahoraTs = Math.floor(Date.now() / 1000);
            const expired = (ahoraTs - parseInt(ts)) > 30 * 24 * 3600; // 30 días
            return sig === esperada && !expired;
        } catch { return false; }
    }
}

module.exports = PdfController;

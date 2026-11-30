/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: GENERACIÓN DE PDF - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints:
 *   GET /api/pdf/oa/:id   — Descarga PDF de OA (estado requerido: aprobada)
 *   GET /api/pdf/ns/:id   — Descarga PDF de NS (estado requerido: entregada)
 *   GET /api/pdf/dev/:id  — Descarga PDF de DEV (estado requerido: aprobada)
 *   GET /api/pdf/da/:id   — Descarga PDF de DA (estado requerido: registrado+)
 *
 * Vista de trazabilidad (para QR):
 *   GET /api/trazabilidad/:numero
 *
 * @version 1.0.0
 */

'use strict';

const express        = require('express');
const { requireAuth } = require('../middlewares/auth');

function createPdfRoutes(pdfController) {
    const router = express.Router();

    // GET /api/pdf/oa/:id
    router.get('/oa/:id', requireAuth, pdfController.descargarOA);

    // GET /api/pdf/ns/:id
    router.get('/ns/:id', requireAuth, pdfController.descargarNS);

    // GET /api/pdf/dev/:id
    router.get('/dev/:id', requireAuth, pdfController.descargarDEV);

    // GET /api/pdf/da/:id
    router.get('/da/:id', requireAuth, pdfController.descargarDA);

    return router;
}

module.exports = createPdfRoutes;

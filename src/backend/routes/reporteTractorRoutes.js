/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: REPORTE TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Configura los endpoints para los reportes de tractores.
 *
 * @version 1.0.0
 * @date 2026-03-06
 */

const express = require('express');
const { requireAuth } = require('../middlewares/auth');
const uploadTractor = require('../middlewares/uploadTractor');

/**
 * Crea las rutas de reportes de tractores
 * @param {ReporteTractorController} controller - Controlador de reportes
 * @returns {Router}
 */
module.exports = function (controller) {
    const router = express.Router();

    // GET /api/tractores/reportes - Lista los reportes
    router.get('/reportes', requireAuth, controller.listar.bind(controller));

    // POST /api/tractores/reporte - Crea un nuevo reporte
    // Se usa middleware 'uploadTractor.single('foto')' para procesar el archivo bajo el campo 'foto'
    router.post('/reporte', requireAuth, uploadTractor.single('foto'), controller.crear.bind(controller));

    return router;
};

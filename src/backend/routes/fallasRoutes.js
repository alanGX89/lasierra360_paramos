/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: FALLAS RECURRENTES - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Define los endpoints para el catálogo de fallas.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const express = require('express');
const { requireAuth } = require('../middlewares/auth');

/**
 * Crea las rutas de fallas recurrentes
 * @param {FallaRecurrenteController} fallaController 
 * @returns {Router}
 */
module.exports = function (fallaController) {
    const router = express.Router();

    // Obtener catálogo de fallas
    router.get('/', requireAuth, (req, res) => fallaController.obtenerTodas(req, res));

    // Crear falla (Mayerly/Gerencia)
    router.post('/', requireAuth, (req, res) => fallaController.crear(req, res));

    // Eliminar falla
    router.delete('/:id', requireAuth, (req, res) => fallaController.eliminar(req, res));

    return router;
};

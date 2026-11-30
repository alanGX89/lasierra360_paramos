/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: GESTION TRACTORES - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Define los endpoints para el catálogo de tractores.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const express = require('express');
const { requireAuth } = require('../middlewares/auth');
const uploadConfig = require('../middlewares/uploadTractor');

/**
 * Crea las rutas de gestión de tractores
 * @param {TractorController} tractorController 
 * @returns {Router}
 */
module.exports = function (tractorController) {
    const router = express.Router();

    // Obtener catálogo de tractores (Para reportes y para gestión)
    router.get('/catalogo', requireAuth, (req, res) => tractorController.obtenerTodos(req, res));

    // Crear tractor (Mayerly/Gerencia) - permite subir foto
    router.post('/catalogo',
        requireAuth,
        uploadConfig.single('foto'),
        (req, res) => tractorController.crear(req, res)
    );

    // Actualizar tractor
    router.put('/catalogo/:id',
        requireAuth,
        uploadConfig.single('foto'),
        (req, res) => tractorController.actualizar(req, res)
    );

    // Sumar un chofer a la máquina (lo usa el técnico al registrar el descargo)
    router.post('/catalogo/:id/choferes',
        requireAuth,
        express.json(),
        (req, res) => tractorController.agregarChofer(req, res)
    );

    // Eliminar tractor
    router.delete('/catalogo/:id',
        requireAuth,
        (req, res) => tractorController.eliminar(req, res)
    );

    return router;
};

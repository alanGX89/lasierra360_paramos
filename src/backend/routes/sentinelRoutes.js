const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');

/**
 * Rutas relacionadas a la tecnología agrícola satelital
 * @param {Object} sentinelController Instancia del controlador
 */
function createSentinelRoutes(sentinelController) {
    const router = express.Router();

    // GET /api/sentinel/analisis/:proyectoId/:loteNombre
    // Requiere autenticación + permiso de ver mapas (excluye rol comercial)
    router.get('/analisis/:proyectoId/:loteNombre', requireAuth, requirePermiso(PERMISOS.MAPAS_VER), async (req, res) => {
        return await sentinelController.getAnalisisForLote(req, res);
    });

    return router;
}

module.exports = createSentinelRoutes;

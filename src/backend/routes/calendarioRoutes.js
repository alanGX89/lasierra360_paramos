/**
 * RUTAS: CALENDARIO AGRÍCOLA — LaSierra360 ERP
 *
 * GET  /api/calendario/eventos       — Todos los eventos (fases + cosechas)
 * GET  /api/calendario/resumen       — Próximas cosechas en 30 días
 * POST /api/calendario/notificar-ahora — Disparo manual de notificaciones
 */

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');

function createCalendarioRoutes(calendarioController) {
    const router = express.Router();

    router.get('/eventos',
        requireAuth,
        requirePermiso(PERMISOS.MAPAS_VER),
        (req, res) => calendarioController.getEventos(req, res)
    );

    router.get('/resumen',
        requireAuth,
        requirePermiso(PERMISOS.MAPAS_VER),
        (req, res) => calendarioController.getResumen(req, res)
    );

    router.post('/notificar-ahora',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_VER), // solo gerente/sysadmin
        (req, res) => calendarioController.notificarAhora(req, res)
    );

    return router;
}

module.exports = createCalendarioRoutes;

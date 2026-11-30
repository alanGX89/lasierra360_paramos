/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: DEVOLUCIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints para gestión de Devoluciones.
 *
 * @version 1.0.0
 * @date 2026-01-29
 */

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');

/**
 * Crea las rutas de devoluciones
 * @param {DevolucionController} devController - Controlador de DEV
 * @returns {Router}
 */
function createDevolucionRoutes(devController) {
    const router = express.Router();

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CONSULTA (GET)
    // ═══════════════════════════════════════════════════════════════════════════

    // GET /api/devoluciones/estadisticas
    router.get(
        '/estadisticas',
        requireAuth,
        requirePermiso(PERMISOS.DEV_VER),
        devController.obtenerEstadisticas
    );

    // GET /api/devoluciones/pendientes
    router.get(
        '/pendientes',
        requireAuth,
        requirePermiso(PERMISOS.DEV_VER),
        devController.obtenerPendientes
    );

    // GET /api/devoluciones/mis-devoluciones
    router.get(
        '/mis-devoluciones',
        requireAuth,
        requirePermiso(PERMISOS.DEV_VER),
        devController.obtenerPorTecnico
    );

    // GET /api/devoluciones/motivos
    router.get(
        '/motivos',
        requireAuth,
        requirePermiso(PERMISOS.DEV_VER),
        devController.obtenerMotivos
    );

    // GET /api/devoluciones/proximo-numero
    router.get(
        '/proximo-numero',
        requireAuth,
        requirePermiso(PERMISOS.DEV_VER),
        devController.obtenerProximoNumero
    );

    // GET /api/devoluciones
    router.get(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.DEV_VER),
        devController.obtenerTodas
    );

    // GET /api/devoluciones/:id
    router.get(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.DEV_VER),
        devController.obtenerPorId
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CREACIÓN (POST)
    // ═══════════════════════════════════════════════════════════════════════════

    // POST /api/devoluciones
    router.post(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.DEV_CREAR),
        devController.crear
    );

    // POST /api/devoluciones/desde-ns/:nsId
    router.post(
        '/desde-ns/:nsId',
        requireAuth,
        requirePermiso(PERMISOS.DEV_CREAR),
        devController.crearDesdeNS
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ACTUALIZACIÓN (PUT)
    // ═══════════════════════════════════════════════════════════════════════════

    // PUT /api/devoluciones/:id
    router.put(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.DEV_CREAR),
        devController.actualizar
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE FLUJO DE TRABAJO (POST)
    // ═══════════════════════════════════════════════════════════════════════════

    // POST /api/devoluciones/:id/aprobar
    router.post(
        '/:id/aprobar',
        requireAuth,
        requirePermiso(PERMISOS.DEV_APROBAR),
        devController.aprobar
    );

    // POST /api/devoluciones/:id/rechazar
    router.post(
        '/:id/rechazar',
        requireAuth,
        requirePermiso(PERMISOS.DEV_RECHAZAR),
        devController.rechazar
    );

    // POST /api/devoluciones/:id/procesar
    router.post(
        '/:id/procesar',
        requireAuth,
        requirePermiso(PERMISOS.DEV_APROBAR),
        devController.procesar
    );

    // POST /api/devoluciones/:id/aprobar-y-procesar
    router.post(
        '/:id/aprobar-y-procesar',
        requireAuth,
        requirePermiso(PERMISOS.DEV_APROBAR),
        devController.aprobarYProcesar
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ELIMINACIÓN (DELETE)
    // ═══════════════════════════════════════════════════════════════════════════

    // DELETE /api/devoluciones/:id
    router.delete(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.DEV_CREAR),
        devController.eliminar
    );

    return router;
}

module.exports = createDevolucionRoutes;

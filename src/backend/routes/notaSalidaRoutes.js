/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: NOTA DE SALIDA - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints para gestión de Notas de Salida.
 *
 * @version 1.0.0
 * @date 2026-01-29
 */

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');

/**
 * Crea las rutas de notas de salida
 * @param {NotaSalidaController} nsController - Controlador de NS
 * @returns {Router}
 */
function createNotaSalidaRoutes(nsController) {
    const router = express.Router();

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CONSULTA (GET)
    // ═══════════════════════════════════════════════════════════════════════════

    // GET /api/notas-salida/estadisticas - Estadísticas (antes de :id para evitar conflicto)
    router.get(
        '/estadisticas',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.obtenerEstadisticas
    );

    // GET /api/notas-salida/pendientes - Notas pendientes
    router.get(
        '/pendientes',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.obtenerPendientes
    );

    // GET /api/notas-salida/ordenes-disponibles - Órdenes aprobadas sin NS
    router.get(
        '/ordenes-disponibles',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.obtenerOrdenesParaNS
    );

    // GET /api/notas-salida/proximo-numero - Próximo número de NS
    router.get(
        '/proximo-numero',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.obtenerProximoNumero
    );

    // GET /api/notas-salida/verificar-stock/:ordenId - Verificar stock para OA
    router.get(
        '/verificar-stock/:ordenId',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.verificarStock
    );

    // GET /api/notas-salida/alternativas - Reemplazo de otra casa comercial
    router.get(
        '/alternativas',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.alternativas
    );

    // GET /api/notas-salida/por-orden/:ordenId - Notas por orden
    router.get(
        '/por-orden/:ordenId',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.obtenerPorOrden
    );

    // GET /api/notas-salida - Todas las notas
    router.get(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.obtenerTodas
    );

    // GET /api/notas-salida/:id - Nota por ID
    router.get(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.NS_VER),
        nsController.obtenerPorId
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CREACIÓN (POST)
    // ═══════════════════════════════════════════════════════════════════════════

    // POST /api/notas-salida - Crear nueva nota
    router.post(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.NS_CREAR),
        nsController.crear
    );

    // POST /api/notas-salida/desde-orden/:ordenId - Crear desde OA aprobada
    router.post(
        '/desde-orden/:ordenId',
        requireAuth,
        requirePermiso(PERMISOS.NS_CREAR),
        nsController.crearDesdeOrden
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE FLUJO DE TRABAJO (POST)
    // ═══════════════════════════════════════════════════════════════════════════

    // POST /api/notas-salida/:id/despachar - Despachar nota
    router.post(
        '/:id/despachar',
        requireAuth,
        requirePermiso(PERMISOS.NS_EDITAR),
        nsController.despachar
    );

    // POST /api/notas-salida/:id/entregar - Registrar entrega
    router.post(
        '/:id/entregar',
        requireAuth,
        requirePermiso(PERMISOS.NS_ENTREGAR),
        nsController.registrarEntrega
    );

    // POST /api/notas-salida/:id/cancelar - Cancelar nota
    router.post(
        '/:id/cancelar',
        requireAuth,
        requirePermiso(PERMISOS.NS_EDITAR),
        nsController.cancelar
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ELIMINACIÓN (DELETE)
    // ═══════════════════════════════════════════════════════════════════════════

    // DELETE /api/notas-salida/:id - Eliminar nota (solo pendientes)
    router.delete(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.NS_EDITAR),
        nsController.eliminar
    );

    return router;
}

module.exports = createNotaSalidaRoutes;

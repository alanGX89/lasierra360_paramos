/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: DESCARGO DE AGROQUÍMICOS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints para gestión de Descargos de Agroquímicos.
 *
 * @version 1.0.0
 * @date 2026-01-29
 */

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');

/**
 * Crea las rutas de descargos
 * @param {DescargoController} daController - Controlador de DA
 * @returns {Router}
 */
function createDescargoRoutes(daController) {
    const router = express.Router();

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CONSULTA (GET)
    // ═══════════════════════════════════════════════════════════════════════════

    // GET /api/descargos/estadisticas
    router.get(
        '/estadisticas',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerEstadisticas
    );

    // GET /api/descargos/borradores
    router.get(
        '/borradores',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerBorradores
    );

    // GET /api/descargos/mis-descargos
    router.get(
        '/mis-descargos',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerPorTecnico
    );

    // GET /api/descargos/ordenes-disponibles
    router.get(
        '/ordenes-disponibles',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerOrdenesParaDA
    );

    // GET /api/descargos/proximo-numero
    router.get(
        '/proximo-numero',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerProximoNumero
    );

    // GET /api/descargos/resumen-productos/:ordenId
    router.get(
        '/resumen-productos/:ordenId',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerResumenProductos
    );

    // GET /api/descargos
    router.get(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerTodos
    );

    // GET /api/descargos/:id
    router.get(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.DA_VER),
        daController.obtenerPorId
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CREACIÓN (POST)
    // ═══════════════════════════════════════════════════════════════════════════

    // POST /api/descargos
    router.post(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.DA_CREAR),
        daController.crear
    );

    // POST /api/descargos/desde-orden/:ordenId
    router.post(
        '/desde-orden/:ordenId',
        requireAuth,
        requirePermiso(PERMISOS.DA_CREAR),
        daController.crearDesdeOrden
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ACTUALIZACIÓN (PUT)
    // ═══════════════════════════════════════════════════════════════════════════

    // PUT /api/descargos/:id
    router.put(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.DA_CREAR),
        daController.actualizar
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE FLUJO DE TRABAJO (POST)
    // ═══════════════════════════════════════════════════════════════════════════

    // POST /api/descargos/:id/registrar
    router.post(
        '/:id/registrar',
        requireAuth,
        requirePermiso(PERMISOS.DA_CREAR),
        daController.registrar
    );

    // POST /api/descargos/:id/validar
    // Mayerly da el OK al descargo del técnico: confirma lo consumido y cierra la OA.
    // Lleva su propio permiso para que el técnico no valide su propio descargo.
    router.post(
        '/:id/validar',
        requireAuth,
        requirePermiso(PERMISOS.DA_VALIDAR),
        daController.validar
    );

    // POST /api/descargos/:id/rechazar
    // Mayerly devuelve el descargo al técnico para que lo corrija (motivo obligatorio)
    router.post(
        '/:id/rechazar',
        requireAuth,
        requirePermiso(PERMISOS.DA_VALIDAR),
        daController.rechazar
    );

    // POST /api/descargos/:id/registrar-y-validar
    router.post(
        '/:id/registrar-y-validar',
        requireAuth,
        requirePermiso(PERMISOS.DA_VALIDAR),
        daController.registrarYValidar
    );

    // POST /api/descargos/:id/aprobar-gerente
    // Ricardo aprueba el descargo completo del flujo
    router.post(
        '/:id/aprobar-gerente',
        requireAuth,
        requirePermiso(PERMISOS.OA_APROBAR),
        daController.aprobarGerente
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ELIMINACIÓN (DELETE)
    // ═══════════════════════════════════════════════════════════════════════════

    // DELETE /api/descargos/:id
    router.delete(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.DA_CREAR),
        daController.eliminar
    );

    return router;
}

module.exports = createDescargoRoutes;

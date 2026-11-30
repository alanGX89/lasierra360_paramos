/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: ORDEN DE APLICACIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints REST para Órdenes de Aplicación (OA):
 *
 * CONSULTA:
 * GET    /api/ordenes                 - Listar órdenes
 * GET    /api/ordenes/pendientes      - Listar pendientes de aprobación
 * GET    /api/ordenes/aprobadas       - Listar aprobadas (para NS)
 * GET    /api/ordenes/proximo-numero  - Obtener próximo número
 * GET    /api/ordenes/estadisticas    - Estadísticas
 * GET    /api/ordenes/flujo           - Flujo completo OA → NS → DEV → DA (seguimiento)
 * GET    /api/ordenes/flujo/reporte.pdf - Informe en PDF del flujo, con los filtros de la pantalla
 * GET    /api/ordenes/:id             - Obtener por ID
 *
 * CREACIÓN/EDICIÓN:
 * POST   /api/ordenes                 - Crear orden (técnico)
 * PUT    /api/ordenes/:id             - Actualizar orden
 * DELETE /api/ordenes/:id             - Eliminar orden (solo borrador)
 *
 * FLUJO DE TRABAJO:
 * POST   /api/ordenes/:id/enviar      - Enviar para aprobación (técnico)
 * POST   /api/ordenes/:id/aprobar     - Aprobar orden (gerente)
 * POST   /api/ordenes/:id/rechazar    - Rechazar orden (gerente)
 * POST   /api/ordenes/:id/ejecutar    - Marcar ejecutada (técnico)
 * POST   /api/ordenes/:id/cancelar    - Cancelar orden
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const express = require('express');
const {
    requireAuth,
    requirePermiso,
    puedeCrearOA,
    puedeAprobarOA,
    PERMISOS
} = require('../middlewares/auth');

/**
 * Crea el router de órdenes
 * @param {OrdenAplicacionController} ordenController - Controlador de órdenes
 * @returns {express.Router}
 */
function createOrdenRoutes(ordenController) {
    const router = express.Router();

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    // Obtener próximo número (antes de :id para evitar conflicto)
    router.get(
        '/proximo-numero',
        requireAuth,
        (req, res) => ordenController.proximoNumero(req, res)
    );

    // Listar pendientes de aprobación
    router.get(
        '/pendientes',
        requireAuth,
        requirePermiso(PERMISOS.OA_VER_TODAS),
        (req, res) => ordenController.listarPendientes(req, res)
    );

    // Listar aprobadas (para generar NS)
    router.get(
        '/aprobadas',
        requireAuth,
        (req, res) => ordenController.listarAprobadas(req, res)
    );

    // Estadísticas
    router.get(
        '/estadisticas',
        requireAuth,
        (req, res) => ordenController.estadisticas(req, res)
    );

    // Flujo completo de seguimiento ("Aplicaciones"). Quien tiene OA_VER_TODAS ve
    // todo; quien solo tiene OA_VER (Franklin, el auxiliar) ve nada más lo suyo —
    // el propio controlador aplica ese recorte.
    router.get(
        '/flujo',
        requireAuth,
        requirePermiso(PERMISOS.OA_VER),
        (req, res) => ordenController.flujoCompleto(req, res)
    );

    // Informe en PDF del mismo flujo, con los mismos filtros de la pantalla
    router.get(
        '/flujo/reporte.pdf',
        requireAuth,
        requirePermiso(PERMISOS.OA_VER),
        (req, res) => ordenController.flujoReportePdf(req, res)
    );

    // Listar todas las órdenes
    router.get(
        '/',
        requireAuth,
        (req, res) => ordenController.listar(req, res)
    );

    // Obtener orden por ID
    router.get(
        '/:id',
        requireAuth,
        (req, res) => ordenController.obtenerPorId(req, res)
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CREACIÓN/EDICIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    // Crear orden (solo técnico)
    router.post(
        '/',
        requireAuth,
        puedeCrearOA,
        (req, res) => ordenController.crear(req, res)
    );

    // Actualizar orden
    router.put(
        '/:id',
        requireAuth,
        puedeCrearOA,
        (req, res) => ordenController.actualizar(req, res)
    );

    // Eliminar orden (solo borrador)
    router.delete(
        '/:id',
        requireAuth,
        puedeCrearOA,
        (req, res) => ordenController.eliminar(req, res)
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE FLUJO DE TRABAJO
    // ═══════════════════════════════════════════════════════════════════════════

    // Enviar para aprobación (técnico)
    router.post(
        '/:id/enviar',
        requireAuth,
        puedeCrearOA,
        (req, res) => ordenController.enviarParaAprobacion(req, res)
    );

    // Aprobar orden (gerente)
    router.post(
        '/:id/aprobar',
        requireAuth,
        puedeAprobarOA,
        (req, res) => ordenController.aprobar(req, res)
    );

    // Rechazar orden (gerente)
    router.post(
        '/:id/rechazar',
        requireAuth,
        puedeAprobarOA,
        (req, res) => ordenController.rechazar(req, res)
    );

    // Marcar como ejecutada (técnico)
    router.post(
        '/:id/ejecutar',
        requireAuth,
        puedeCrearOA,
        (req, res) => ordenController.marcarEjecutada(req, res)
    );

    // Cancelar orden
    router.post(
        '/:id/cancelar',
        requireAuth,
        (req, res) => ordenController.cancelar(req, res)
    );

    return router;
}

module.exports = createOrdenRoutes;

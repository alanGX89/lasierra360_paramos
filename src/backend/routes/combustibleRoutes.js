/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: COMBUSTIBLE (DIÉSEL Y GASOLINA) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *   GET  /api/combustible/resumen?mes=AAAA-MM         - saldos, movimientos, consumo por equipo
 *   POST /api/combustible/movimientos                  - ingreso | egreso (vale) | ajuste
 *   POST /api/combustible/movimientos/:id/anular       - con motivo; queda en el historial
 *   POST /api/combustible/vales-anulados[/:id/quitar]  - vale anulado en el talonario (sin litros)
 *   POST|PUT /api/combustible/equipos[/:id]            - máquinas y vehículos
 *   GET  /api/combustible/excel?mes=AAAA-MM            - balance del mes (formato RV.FADM.01.2)
 *   GET  /api/combustible/reporte.pdf | reporte.xlsx   - reporte con filtros y secciones (para la administración)
 * Tablas de la migración 035.
 */
'use strict';

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');
const CombustibleService = require('../services/CombustibleService');
const CombustibleReportePdfService = require('../services/CombustibleReportePdfService');

const router = express.Router();
router.use(requireAuth);
const ver = requirePermiso(PERMISOS.COMBUSTIBLE_VER);
const editar = requirePermiso(PERMISOS.COMBUSTIBLE_EDITAR);

const quien = (req) => (req.usuario && (req.usuario.nombre_completo || req.usuario.username)) || 'sistema';
/** Errores de negocio con su código; el resto, 500 sin detalles internos */
const responder = (fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (e) {
        if (e instanceof CombustibleService.ErrorCombustible) return res.status(e.status).json({ success: false, error: e.message, message: e.message });
        console.error(`Combustible ${req.method} ${req.path}:`, e.message);
        res.status(500).json({ success: false, error: 'No se pudo completar la operación', message: 'No se pudo completar la operación' });
    }
};

router.get('/resumen', ver, responder(async (req, res) => {
    res.json({ success: true, data: await CombustibleService.resumen(req.query.mes) });
}));

router.post('/movimientos', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CombustibleService.registrar(req.body || {}, quien(req)) });
}));

router.post('/movimientos/:id/anular', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CombustibleService.anular(parseInt(req.params.id, 10), req.body && req.body.motivo, quien(req)) });
}));

// Vales anulados en el talonario (no entregaron combustible)
router.post('/vales-anulados', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CombustibleService.anularVale(req.body || {}, quien(req)) });
}));

router.post('/vales-anulados/:id/quitar', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CombustibleService.quitarValeAnulado(parseInt(req.params.id, 10), req.body && req.body.motivo, quien(req)) });
}));

router.post('/equipos', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CombustibleService.crearEquipo(req.body || {}) });
}));

router.put('/equipos/:id', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CombustibleService.editarEquipo(parseInt(req.params.id, 10), req.body || {}) });
}));

// Reporte con filtros: ?desde&hasta&combustible&tipo&equipo_id&persona&proveedor&anulados&orden&secciones
router.get('/reporte.pdf', ver, responder(async (req, res) => {
    const { buffer, nombre } = await CombustibleReportePdfService.generar(req.query, quien(req));
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}"`, 'Content-Length': buffer.length });
    res.send(buffer);
}));

router.get('/reporte.xlsx', ver, responder(async (req, res) => {
    const { buffer, nombre } = await CombustibleService.reporteExcel(req.query, quien(req));
    res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${nombre}"`,
        'Content-Length': buffer.length
    });
    res.send(buffer);
}));

router.get('/excel', ver, responder(async (req, res) => {
    const { buffer, nombre } = await CombustibleService.excel(req.query.mes, quien(req));
    res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${nombre}"`,
        'Content-Length': buffer.length
    });
    res.send(buffer);
}));

module.exports = router;

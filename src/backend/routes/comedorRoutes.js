/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: PERSONAL Y COMEDOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *   GET  /api/comedor/dia?fecha=AAAA-MM-DD           - planilla: comensales, raciones y totales
 *   PUT  /api/comedor/racion                          - marca una comida { fecha, comida, comensal_id, cantidad } (0 = quitar)
 *   POST /api/comedor/raciones                        - varias marcas { fecha, marcas: [...] }
 *   POST /api/comedor/dia/copiar                      - copia el día anterior (o { desde }) sin pisar lo marcado
 *   GET|POST|PUT /api/comedor/comensales[/:id]
 *   GET  /api/comedor/viveres                         - productos con saldo y movimientos recientes
 *   POST|PUT /api/comedor/viveres/productos[/:id]
 *   POST /api/comedor/viveres/compra | /salida        - varias líneas de una vez
 *   POST /api/comedor/viveres/ajuste                  - conteo físico
 *   POST /api/comedor/viveres/movimientos/:id/anular
 *   PUT  /api/comedor/viveres/movimientos/:id          - editar una compra (solo rol administrador)
 *   GET  /api/comedor/reporte.pdf | reporte.xlsx      - ?desde&hasta&tipo&empresa&secciones
 * Tablas de la migración 036.
 */
'use strict';

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');
const ComedorService = require('../services/ComedorService');
const ComedorReportePdfService = require('../services/ComedorReportePdfService');

const router = express.Router();
router.use(requireAuth);
const ver = requirePermiso(PERMISOS.COMEDOR_VER);
const editar = requirePermiso(PERMISOS.COMEDOR_EDITAR);
// Editar una compra ya registrada (y ver quién la cargó/editó) es solo para el rol Administrador
const soloAdmin = (req, res, next) => {
    if (req.usuario && req.usuario.rol === 'administrador') return next();
    return res.status(403).json({ success: false, error: 'Solo el administrador puede hacer esto', message: 'Solo el administrador puede hacer esto' });
};

const quien = (req) => (req.usuario && (req.usuario.nombre_completo || req.usuario.username)) || 'sistema';
const responder = (fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (e) {
        if (e instanceof ComedorService.ErrorComedor) return res.status(e.status).json({ success: false, error: e.message, message: e.message });
        console.error(`Comedor ${req.method} ${req.path}:`, e.message);
        res.status(500).json({ success: false, error: 'No se pudo completar la operación', message: 'No se pudo completar la operación' });
    }
};
const ok = (res, data) => res.json({ success: true, data });

// Planilla del día
router.get('/dia', ver, responder(async (req, res) => ok(res, await ComedorService.dia(req.query.fecha))));
router.put('/racion', editar, responder(async (req, res) => ok(res, await ComedorService.marcar(req.body || {}, quien(req)))));
router.post('/raciones', editar, responder(async (req, res) => {
    const b = req.body || {};
    ok(res, await ComedorService.marcarVarios(b.fecha, Array.isArray(b.marcas) ? b.marcas : [], quien(req)));
}));
router.post('/dia/copiar', editar, responder(async (req, res) => {
    const b = req.body || {};
    ok(res, await ComedorService.copiarDia(b.fecha, b.desde, quien(req)));
}));

// Comensales
router.get('/comensales', ver, responder(async (req, res) => ok(res, await ComedorService.comensales({ todos: req.query.todos === '1' }))));
router.post('/comensales', editar, responder(async (req, res) => ok(res, await ComedorService.crearComensal(req.body || {}))));
router.put('/comensales/:id', editar, responder(async (req, res) => ok(res, await ComedorService.editarComensal(parseInt(req.params.id, 10), req.body || {}))));

// Víveres
router.get('/viveres', ver, responder(async (req, res) => ok(res, await ComedorService.viveres())));
router.post('/viveres/productos', editar, responder(async (req, res) => ok(res, await ComedorService.crearProducto(req.body || {}))));
router.put('/viveres/productos/:id', editar, responder(async (req, res) => ok(res, await ComedorService.editarProducto(parseInt(req.params.id, 10), req.body || {}))));
router.post('/viveres/compra', editar, responder(async (req, res) => ok(res, await ComedorService.registrar('ingreso', req.body || {}, quien(req)))));
router.post('/viveres/salida', editar, responder(async (req, res) => ok(res, await ComedorService.registrar('salida', req.body || {}, quien(req)))));
router.post('/viveres/ajuste', editar, responder(async (req, res) => ok(res, await ComedorService.ajustar(req.body || {}, quien(req)))));
router.post('/viveres/movimientos/:id/anular', editar, responder(async (req, res) => {
    await ComedorService.anular(parseInt(req.params.id, 10), req.body && req.body.motivo, quien(req));
    ok(res, null);
}));
router.put('/viveres/movimientos/:id', soloAdmin, responder(async (req, res) =>
    ok(res, await ComedorService.editarMovimiento(parseInt(req.params.id, 10), req.body || {}, quien(req)))));

// Reportes para contabilidad
router.get('/reporte.pdf', ver, responder(async (req, res) => {
    const { buffer, nombre } = await ComedorReportePdfService.generar(req.query, quien(req));
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}"`, 'Content-Length': buffer.length });
    res.send(buffer);
}));
router.get('/reporte.xlsx', ver, responder(async (req, res) => {
    const { buffer, nombre } = await ComedorService.excel(req.query, quien(req));
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nombre}"`, 'Content-Length': buffer.length });
    res.send(buffer);
}));

module.exports = router;

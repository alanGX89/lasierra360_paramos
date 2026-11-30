/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: CASAS COMERCIALES (proveedores de agroquímicos) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *   GET    /api/casas-comerciales[?activo=true|false]  - listar
 *   GET    /api/casas-comerciales/:id                  - detalle
 *   GET    /api/casas-comerciales/:id/productos         - productos del inventario de esa casa (solo lectura)
 *   POST   /api/casas-comerciales                       - crear
 *   PUT    /api/casas-comerciales/:id                    - editar
 *   DELETE /api/casas-comerciales/:id                    - desactivar (no se borra)
 *   POST   /api/casas-comerciales/:id/reactivar          - reactivar
 * Tabla de la migración 052.
 */
'use strict';

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');
const CasaComercialService = require('../services/CasaComercialService');

const router = express.Router();
router.use(requireAuth);
const ver = requirePermiso(PERMISOS.CASA_COMERCIAL_VER);
const editar = requirePermiso(PERMISOS.CASA_COMERCIAL_EDITAR);

const responder = (fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (e) {
        if (e instanceof CasaComercialService.ErrorCasaComercial) {
            return res.status(e.status).json({ success: false, error: e.message, message: e.message });
        }
        console.error(`CasaComercial ${req.method} ${req.path}:`, e.message);
        res.status(500).json({ success: false, error: 'No se pudo completar la operación', message: 'No se pudo completar la operación' });
    }
};

router.get('/', ver, responder(async (req, res) => {
    res.json({ success: true, data: await CasaComercialService.listar(req.query.activo) });
}));

router.get('/:id/productos', ver, responder(async (req, res) => {
    res.json({ success: true, data: await CasaComercialService.productosDe(parseInt(req.params.id, 10)) });
}));

router.get('/:id', ver, responder(async (req, res) => {
    res.json({ success: true, data: await CasaComercialService.obtener(parseInt(req.params.id, 10)) });
}));

router.post('/', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CasaComercialService.crear(req.body || {}) });
}));

router.put('/:id', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CasaComercialService.editar(parseInt(req.params.id, 10), req.body || {}) });
}));

router.delete('/:id', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CasaComercialService.desactivar(parseInt(req.params.id, 10)) });
}));

router.post('/:id/reactivar', editar, responder(async (req, res) => {
    res.json({ success: true, data: await CasaComercialService.reactivar(parseInt(req.params.id, 10)) });
}));

module.exports = router;

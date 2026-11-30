/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: PRODUCCIÓN — Planificación, Preparación del Área y Siembra
 * ═══════════════════════════════════════════════════════════════════════════════
 *   GET  /api/produccion/contexto                       campañas, lotes, variedades, tractores y lo que puede hacer el usuario
 *   GET|POST|PUT /api/produccion/variedades[/:id]
 *
 *   Siembra (RV.FPRO.03.1)
 *   GET  /siembras?campania_id            · GET /siembras/resumen?campania_id · GET /siembras/:id
 *   POST /siembras                        · PUT /siembras/:id
 *   POST /siembras/:id/avance             · DELETE /siembras/avance/:id
 *   GET  /siembras/reporte.pdf|.xlsx?campania_id
 *
 *   Preparación del Área (RV.FPRO.02.1)
 *   GET  /preparaciones?campania_id       · GET /preparaciones/:id · GET /lotes/:id/historial
 *   POST /preparaciones (lote_ids[])      · PUT /preparaciones/:id (bloques 1 y 2)
 *   POST /preparaciones/:id/riesgos       · POST /preparaciones/riesgos/:id/cerrar
 *   POST /preparaciones/:id/labores       · POST /preparaciones/:id/enmiendas · POST /preparaciones/(labor|enmienda)/:id/anular
 *   POST /preparaciones/:id/desvios       · POST /preparaciones/desvios/:id/cerrar
 *   POST /preparaciones/:id/liberar       · POST /preparaciones/:id/anular
 *   GET  /preparaciones/reporte.pdf?campania_id[&id]
 *
 *   Programa Maestro (RV.FPRO.01.1)
 *   GET  /planes/:campania_id             · POST /planes · PUT /planes/:id
 *   POST /planes/:id/lotes|preparacion|recursos · PUT /planes/lotes/:id · DELETE /planes/(lote|preparacion|recurso)/:id
 *   POST /planes/:id/aprobar              · POST /planes/:id/reabrir
 *   GET  /planes/:campania_id/reporte.pdf
 *   GET|POST|PUT /paquetes[/:id]          · POST /paquetes/ejemplo
 * Tablas de la migración 038.
 */
'use strict';

const express = require('express');
const db = require('../config/database');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');
const { tienePermiso } = require('../config/roles');
const { ErrorProduccion } = require('../services/ProduccionComun');
const SiembraService = require('../services/SiembraService');
const PreparacionService = require('../services/PreparacionService');
const PlanCampaniaService = require('../services/PlanCampaniaService');
const PlanBocetoService = require('../services/PlanBocetoService');
const ProduccionPdfService = require('../services/ProduccionPdfService');

const router = express.Router();
router.use(requireAuth);

const P = {
    siembraVer: requirePermiso(PERMISOS.SIEMBRA_VER), siembraCrear: requirePermiso(PERMISOS.SIEMBRA_CREAR), siembraEditar: requirePermiso(PERMISOS.SIEMBRA_EDITAR),
    prepVer: requirePermiso(PERMISOS.PREP_VER), prepEditar: requirePermiso(PERMISOS.PREP_EDITAR), prepLiberar: requirePermiso(PERMISOS.PREP_LIBERAR),
    planVer: requirePermiso(PERMISOS.PLAN_VER), planEditar: requirePermiso(PERMISOS.PLAN_EDITAR), planAprobar: requirePermiso(PERMISOS.PLAN_APROBAR)
};

const quien = (req) => (req.usuario && (req.usuario.nombre_completo || req.usuario.username)) || 'sistema';
const usuario = (req) => ({ id: req.usuario && req.usuario.id, nombre: quien(req) });
const id = (req, k = 'id') => { const n = parseInt(req.params[k], 10); if (!Number.isInteger(n)) throw new ErrorProduccion(400, 'Id inválido'); return n; };
const responder = (fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (e) {
        if (e instanceof ErrorProduccion) return res.status(e.status).json({ success: false, error: e.message, message: e.message });
        console.error(`Producción ${req.method} ${req.path}:`, e.message);
        res.status(500).json({ success: false, error: 'No se pudo completar la operación', message: 'No se pudo completar la operación' });
    }
};
const ok = (res, data) => res.json({ success: true, data });
const enviar = (res, { buffer, nombre }, tipo) => {
    const pdf = tipo === 'pdf';
    res.set({
        'Content-Type': pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `${pdf ? 'inline' : 'attachment'}; filename="${nombre}"`, 'Content-Length': buffer.length
    });
    res.send(buffer);
};
const campaniaDe = (req) => { const n = parseInt(req.query.campania_id, 10); if (!Number.isInteger(n)) throw new ErrorProduccion(400, 'Elija la campaña'); return n; };

// ── Contexto para las pantallas ─────────────────────────────────────────────
router.get('/contexto', responder(async (req, res) => {
    const rol = req.session.rol;
    const puede = {
        siembra_ver: tienePermiso(rol, PERMISOS.SIEMBRA_VER), siembra_crear: tienePermiso(rol, PERMISOS.SIEMBRA_CREAR), siembra_editar: tienePermiso(rol, PERMISOS.SIEMBRA_EDITAR),
        prep_ver: tienePermiso(rol, PERMISOS.PREP_VER), prep_editar: tienePermiso(rol, PERMISOS.PREP_EDITAR), prep_liberar: tienePermiso(rol, PERMISOS.PREP_LIBERAR),
        plan_ver: tienePermiso(rol, PERMISOS.PLAN_VER), plan_editar: tienePermiso(rol, PERMISOS.PLAN_EDITAR), plan_aprobar: tienePermiso(rol, PERMISOS.PLAN_APROBAR)
    };
    if (!Object.values(puede).some(Boolean)) throw new ErrorProduccion(403, 'No tiene acceso a Producción');
    const [campanias, lotes, variedades, tractores] = await Promise.all([
        db.query(`SELECT id, codigo, nombre, tipo, anio, activa, fecha_inicio::text AS fecha_inicio, fecha_fin::text AS fecha_fin FROM campanias ORDER BY fecha_inicio DESC NULLS LAST, id DESC`),
        db.query(`SELECT lm.id, lm.nombre, lm.area_ha, g.nombre AS bloque FROM lotes_mapa lm LEFT JOIN grupos_lotes g ON g.id = lm.grupo_id
                   WHERE lm.activo AND lm.nombre !~* '^(campamento|bloque )' ORDER BY lm.nombre`),
        db.query(`SELECT id, cultivo, nombre, ciclo_dias FROM variedades WHERE activo ORDER BY cultivo, nombre`),
        db.query(`SELECT id, identificador, marca, modelo FROM tractores WHERE coalesce(estado_general, 'ACTIVO') = 'ACTIVO' ORDER BY identificador`)
    ]);
    ok(res, { campanias: campanias.rows, lotes: lotes.rows, variedades: variedades.rows, tractores: tractores.rows, puede,
        catalogos: { ...PreparacionService.catalogos, usos: SiembraService.USOS, estados_cultivo: SiembraService.ESTADOS_CULTIVO }, usuario: quien(req) });
}));

// Catálogo de bodega (para enlazar insumos del paquete y enmiendas): solo lo necesario
router.get('/productos', responder(async (req, res) => {
    const rol = req.session.rol;
    if (!tienePermiso(rol, PERMISOS.PLAN_VER) && !tienePermiso(rol, PERMISOS.PREP_VER)) throw new ErrorProduccion(403, 'Sin acceso');
    ok(res, (await db.query(`SELECT id, nombre, ingrediente_activo, unidad::text AS unidad, stock_actual FROM productos WHERE activo ORDER BY nombre`)).rows);
}));

// ── Variedades ──────────────────────────────────────────────────────────────
const editarVariedad = (req, res, next) => (tienePermiso(req.session.rol, PERMISOS.SIEMBRA_CREAR) || tienePermiso(req.session.rol, PERMISOS.PLAN_EDITAR)
    ? next() : res.status(403).json({ success: false, error: 'No tiene permiso para editar variedades' }));
router.get('/variedades', responder(async (req, res) => ok(res, await SiembraService.variedades())));
router.post('/variedades', editarVariedad, responder(async (req, res) => ok(res, await SiembraService.guardarVariedad(null, req.body || {}))));
router.put('/variedades/:id', editarVariedad, responder(async (req, res) => ok(res, await SiembraService.guardarVariedad(id(req), req.body || {}))));

// ── Siembra ─────────────────────────────────────────────────────────────────
router.get('/siembras/resumen', P.siembraVer, responder(async (req, res) => ok(res, await SiembraService.resumen(campaniaDe(req)))));
router.get('/siembras/reporte.pdf', P.siembraVer, responder(async (req, res) => enviar(res, await ProduccionPdfService.siembra(campaniaDe(req), quien(req)), 'pdf')));
router.get('/siembras/reporte.xlsx', P.siembraVer, responder(async (req, res) => enviar(res, await SiembraService.excel(campaniaDe(req), quien(req)), 'xlsx')));
router.get('/siembras', P.siembraVer, responder(async (req, res) => ok(res, await SiembraService.listar({ campania_id: campaniaDe(req), lote_id: parseInt(req.query.lote_id, 10) || null }))));
router.get('/siembras/:id', P.siembraVer, responder(async (req, res) => ok(res, await SiembraService.detalle(id(req)))));
router.post('/siembras', P.siembraCrear, responder(async (req, res) => ok(res, await SiembraService.crear(req.body || {}, usuario(req)))));
router.put('/siembras/:id', P.siembraEditar, responder(async (req, res) => ok(res, await SiembraService.editar(id(req), req.body || {}, usuario(req)))));
router.post('/siembras/:id/avance', P.siembraEditar, responder(async (req, res) => ok(res, await SiembraService.registrarAvance(id(req), req.body || {}, quien(req)))));
router.delete('/siembras/avance/:id', P.siembraEditar, responder(async (req, res) => ok(res, await SiembraService.borrarAvance(id(req)))));

// ── Preparación del Área ────────────────────────────────────────────────────
router.get('/preparaciones/reporte.pdf', P.prepVer, responder(async (req, res) => {
    const una = parseInt(req.query.id, 10) || null;
    enviar(res, await ProduccionPdfService.preparacion(una ? null : campaniaDe(req), una, quien(req)), 'pdf');
}));
router.get('/preparaciones', P.prepVer, responder(async (req, res) => {
    const lista = await PreparacionService.listar({ campania_id: campaniaDe(req), estado: req.query.estado || null });
    ok(res, { ordenes: lista, totales: PreparacionService.resumir(lista) });
}));
router.get('/preparaciones/:id', P.prepVer, responder(async (req, res) => ok(res, await PreparacionService.detalle(id(req)))));
router.get('/lotes/:id/historial', P.prepVer, responder(async (req, res) => ok(res, await PreparacionService.historial(id(req), parseInt(req.query.campania_id, 10) || null))));
router.post('/preparaciones', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.programar(req.body || {}, usuario(req)))));
router.put('/preparaciones/:id', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.editar(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/:id/riesgos', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.agregarRiesgo(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/riesgos/:id/cerrar', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.cerrarRiesgo(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/:id/labores', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.registrarLabor(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/:id/enmiendas', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.registrarEnmienda(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/:tipo(labor|enmienda)/:id/anular', P.prepEditar, responder(async (req, res) =>
    ok(res, await PreparacionService.anularRegistro(req.params.tipo, id(req), req.body && req.body.motivo))));
router.post('/preparaciones/:id/desvios', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.registrarDesvio(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/desvios/:id/cerrar', P.prepEditar, responder(async (req, res) => ok(res, await PreparacionService.cerrarDesvio(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/:id/liberar', P.prepLiberar, responder(async (req, res) => ok(res, await PreparacionService.liberar(id(req), req.body || {}, quien(req)))));
router.post('/preparaciones/:id/anular', P.prepLiberar, responder(async (req, res) => ok(res, await PreparacionService.anular(id(req), req.body && req.body.motivo))));

// ── Programa Maestro de Campaña ─────────────────────────────────────────────
// Boceto independiente: no escribe en el plan formal, en siembras ni en mapas.
router.get('/planes/:campania_id/boceto', P.planVer, responder(async (req, res) =>
    ok(res, await PlanBocetoService.obtener(id(req, 'campania_id')))));
router.put('/planes/:campania_id/boceto', P.planEditar, responder(async (req, res) =>
    ok(res, await PlanBocetoService.guardar(id(req, 'campania_id'), req.body || {}, quien(req)))));

router.get('/paquetes', P.planVer, responder(async (req, res) => ok(res, await PlanCampaniaService.paquetes())));
router.post('/paquetes/ejemplo', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.crearEjemplo(quien(req)))));
router.get('/paquetes/:id', P.planVer, responder(async (req, res) => ok(res, await PlanCampaniaService.paquete(id(req)))));
router.post('/paquetes', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.guardarPaquete(null, req.body || {}, quien(req)))));
router.put('/paquetes/:id', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.guardarPaquete(id(req), req.body || {}, quien(req)))));

router.get('/planes/:campania_id/reporte.pdf', P.planVer, responder(async (req, res) => enviar(res, await ProduccionPdfService.plan(id(req, 'campania_id'), quien(req)), 'pdf')));
// Filtrado por cultivo/variedad/lote ("todo lo que se planea cultivar" de un recorte),
// con el mapa de esos lotes dibujado como polígonos reales (no una foto del mapa).
router.get('/planes/:campania_id/reporte-filtrado.pdf', P.planVer, responder(async (req, res) =>
    enviar(res, await ProduccionPdfService.planFiltrado(id(req, 'campania_id'), quien(req),
        { cultivo: req.query.cultivo, variedad: req.query.variedad, lote_id: req.query.lote_id }), 'pdf')));
router.get('/planes/:campania_id', P.planVer, responder(async (req, res) => ok(res, await PlanCampaniaService.plan(id(req, 'campania_id')))));
router.post('/planes', P.planEditar, responder(async (req, res) => {
    const c = parseInt((req.body || {}).campania_id, 10);
    if (!Number.isInteger(c)) throw new ErrorProduccion(400, 'Elija la campaña');
    ok(res, await PlanCampaniaService.crearPlan(c, quien(req)));
}));
router.put('/planes/lotes/:id', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.editarLote(id(req), req.body || {}, quien(req)))));
router.get('/planes/lotes/:id/historial', P.planVer, responder(async (req, res) => ok(res, await PlanCampaniaService.historialLote(id(req)))));
router.delete('/planes/:tipo(lote|preparacion|recurso)/:id', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.quitar(req.params.tipo, id(req)))));
router.put('/planes/:id', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.editarPlan(id(req), req.body || {}))));
router.post('/planes/:id/lotes', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.agregarLotes(id(req), req.body || {}))));
router.post('/planes/:id/preparacion', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.agregarPreparacion(id(req), req.body || {}))));
router.post('/planes/:id/recursos', P.planEditar, responder(async (req, res) => ok(res, await PlanCampaniaService.agregarRecurso(id(req), req.body || {}))));
router.post('/planes/:id/aprobar', P.planAprobar, responder(async (req, res) => ok(res, await PlanCampaniaService.aprobar(id(req), quien(req)))));
router.post('/planes/:id/reabrir', P.planAprobar, responder(async (req, res) => ok(res, await PlanCampaniaService.reabrir(id(req), req.body && req.body.motivo, quien(req)))));

module.exports = router;

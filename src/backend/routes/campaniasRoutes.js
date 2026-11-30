/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: CAMPAÑAS, SIEMBRAS, COSTOS Y RENTABILIDAD - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Las tablas (campanias, siembras, costos_siembra) y la vista de margen por
 * hectárea (v_margen_por_siembra) ya existían desde la migración 018; esto es
 * lo que faltaba: el endpoint de API y las pantallas que las usan.
 *
 *   GET   /api/campanias                    - Listar
 *   POST  /api/campanias                    - Crear
 *   PATCH /api/campanias/:id/activar        - Marcar activa (desactiva otras del mismo tipo)
 *
 *   GET   /api/siembras?campania_id=&estado=
 *   POST  /api/siembras                     - Lote + cultivo + campaña
 *   PATCH /api/siembras/:id                 - Estado, fecha/rendimiento de cosecha
 *
 *   GET   /api/siembras/:id/costos
 *   POST  /api/siembras/:id/costos          - Maquinaria, mano de obra, servicio...
 *
 *   GET   /api/rentabilidad?campania_id=    - v_margen_por_siembra
 */

const express = require('express');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');
const db = require('../config/database');
const SiembraService = require('../services/SiembraService');

const router = express.Router();
router.use(requireAuth);

function fallo(res, status, message) {
    return res.status(status).json({ success: false, message, error: message });
}

function texto(v) { return typeof v === 'string' ? v.trim() : ''; }
function numeroOrNull(v) { return v === '' || v === null || v === undefined ? null : Number(v); }

// ═══════════════════════════════════════════════════════════════════════════════
// CAMPAÑAS
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/campanias', requirePermiso(PERMISOS.CAMPANIA_VER), async (req, res) => {
    try {
        const result = await db.query(
            'SELECT * FROM campanias ORDER BY fecha_inicio DESC NULLS LAST, id DESC'
        );
        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('[campanias] GET /campanias:', error.message);
        fallo(res, 500, 'Error al obtener campañas');
    }
});

router.post('/campanias', requirePermiso(PERMISOS.CAMPANIA_CREAR), async (req, res) => {
    try {
        const body = req.body || {};
        const codigo = texto(body.codigo);
        const nombre = texto(body.nombre);
        const tipo = texto(body.tipo).toUpperCase();
        const anio = parseInt(body.anio, 10);

        if (!codigo) return fallo(res, 400, 'El código de la campaña es obligatorio (ej. INV-27)');
        if (!nombre) return fallo(res, 400, 'El nombre de la campaña es obligatorio');
        if (!['VERANO', 'INVIERNO'].includes(tipo)) return fallo(res, 400, 'El tipo debe ser VERANO o INVIERNO');
        if (!Number.isInteger(anio) || anio < 2000) return fallo(res, 400, 'El año no es válido');

        const result = await db.query(
            `INSERT INTO campanias (codigo, nombre, tipo, anio, fecha_inicio, fecha_fin, activa)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
            [codigo, nombre, tipo, anio, body.fecha_inicio || null, body.fecha_fin || null, !!body.activa]
        );
        res.status(201).json({ success: true, data: result.rows[0] });
    } catch (error) {
        if (error.code === '23505') return fallo(res, 400, 'Ya existe una campaña con ese código');
        console.error('[campanias] POST /campanias:', error.message);
        fallo(res, 500, 'Error al crear la campaña');
    }
});

router.patch('/campanias/:id/activar', requirePermiso(PERMISOS.CAMPANIA_CREAR), async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) return fallo(res, 400, 'Id inválido');
    try {
        const actual = await db.query('SELECT tipo FROM campanias WHERE id = $1', [id]);
        if (actual.rows.length === 0) return fallo(res, 404, 'Campaña no encontrada');

        // Solo una campaña activa por tipo (VERANO / INVIERNO) a la vez.
        await db.query('UPDATE campanias SET activa = FALSE WHERE tipo = $1', [actual.rows[0].tipo]);
        const result = await db.query('UPDATE campanias SET activa = TRUE WHERE id = $1 RETURNING *', [id]);
        res.json({ success: true, data: result.rows[0] });
    } catch (error) {
        console.error('[campanias] PATCH /campanias/:id/activar:', error.message);
        fallo(res, 500, 'Error al activar la campaña');
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// SIEMBRAS
// ═══════════════════════════════════════════════════════════════════════════════

const COLUMNAS_SIEMBRA = `
    s.id, s.lote_id, lm.nombre AS lote_nombre, s.campania_id, c.codigo AS campania_codigo,
    c.nombre AS campania_nombre, s.cultivo, s.variedad, s.fecha_siembra,
    coalesce(s.area_ha, lm.area_ha) AS area_ha, s.densidad, s.estado,
    s.fecha_cosecha, s.rendimiento_tn, s.observaciones, s.created_at
`;

router.get('/siembras', requirePermiso(PERMISOS.SIEMBRA_VER), async (req, res) => {
    try {
        const condiciones = [];
        const valores = [];
        if (req.query.campania_id) { valores.push(req.query.campania_id); condiciones.push(`s.campania_id = $${valores.length}`); }
        if (req.query.estado) { valores.push(req.query.estado); condiciones.push(`s.estado = $${valores.length}`); }

        const result = await db.query(
            `SELECT ${COLUMNAS_SIEMBRA}
             FROM siembras s
             JOIN lotes_mapa lm ON lm.id = s.lote_id
             JOIN campanias c ON c.id = s.campania_id
             ${condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : ''}
             ORDER BY s.fecha_siembra DESC NULLS LAST, s.id DESC`,
            valores
        );
        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('[campanias] GET /siembras:', error.message);
        fallo(res, 500, 'Error al obtener siembras');
    }
});

// Registrar una siembra: lo hace SiembraService (Control de Siembra, migración 038), con las
// mismas reglas que la pantalla "Avance de Siembra y DDS": un lote puede tener dos variedades
// y, si el lote no está liberado en Preparación del Área, hay que decir por qué.
router.post('/siembras', requirePermiso(PERMISOS.SIEMBRA_CREAR), async (req, res) => {
    try {
        const s = await SiembraService.crear(req.body || {}, { id: req.usuario.id });
        const siembra = await db.query(
            `SELECT ${COLUMNAS_SIEMBRA} FROM siembras s
             JOIN lotes_mapa lm ON lm.id = s.lote_id JOIN campanias c ON c.id = s.campania_id
             WHERE s.id = $1`,
            [s.id]
        );
        res.status(201).json({ success: true, data: siembra.rows[0] });
    } catch (error) {
        if (error instanceof SiembraService.ErrorProduccion) return fallo(res, error.status, error.message);
        console.error('[campanias] POST /siembras:', error.message);
        fallo(res, 500, 'Error al registrar la siembra');
    }
});

router.patch('/siembras/:id', requirePermiso(PERMISOS.SIEMBRA_EDITAR), async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) return fallo(res, 400, 'Id inválido');
    try {
        const body = req.body || {};
        const estado = texto(body.estado);
        if (estado && !['planificado', 'sembrado', 'cosechado', 'perdido'].includes(estado)) {
            return fallo(res, 400, 'Estado inválido');
        }

        const result = await db.query(
            `UPDATE siembras SET
                estado = coalesce($1, estado),
                fecha_cosecha = coalesce($2, fecha_cosecha),
                rendimiento_tn = coalesce($3, rendimiento_tn),
                observaciones = coalesce($4, observaciones),
                updated_at = NOW()
             WHERE id = $5 RETURNING id`,
            [estado || null, body.fecha_cosecha || null, numeroOrNull(body.rendimiento_tn), texto(body.observaciones) || null, id]
        );
        if (result.rows.length === 0) return fallo(res, 404, 'Siembra no encontrada');

        const siembra = await db.query(
            `SELECT ${COLUMNAS_SIEMBRA} FROM siembras s
             JOIN lotes_mapa lm ON lm.id = s.lote_id JOIN campanias c ON c.id = s.campania_id
             WHERE s.id = $1`,
            [id]
        );
        res.json({ success: true, data: siembra.rows[0] });
    } catch (error) {
        console.error('[campanias] PATCH /siembras/:id:', error.message);
        fallo(res, 500, 'Error al actualizar la siembra');
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// COSTOS DE LA SIEMBRA (maquinaria, mano de obra, servicios — no insumos)
// ═══════════════════════════════════════════════════════════════════════════════

const TIPOS_COSTO = ['maquinaria', 'mano_obra', 'servicio', 'flete', 'otro'];

router.get('/siembras/:id/costos', requirePermiso(PERMISOS.COSTO_VER), async (req, res) => {
    const siembraId = parseInt(req.params.id, 10);
    if (!Number.isInteger(siembraId)) return fallo(res, 400, 'Id inválido');
    try {
        const result = await db.query(
            'SELECT * FROM costos_siembra WHERE siembra_id = $1 ORDER BY fecha DESC, id DESC',
            [siembraId]
        );
        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('[campanias] GET /siembras/:id/costos:', error.message);
        fallo(res, 500, 'Error al obtener los costos');
    }
});

router.post('/siembras/:id/costos', requirePermiso(PERMISOS.COSTO_CREAR), async (req, res) => {
    const siembraId = parseInt(req.params.id, 10);
    if (!Number.isInteger(siembraId)) return fallo(res, 400, 'Id inválido');
    try {
        const body = req.body || {};
        const tipo = texto(body.tipo).toLowerCase();
        const monto = numeroOrNull(body.monto);

        if (!body.fecha) return fallo(res, 400, 'La fecha es obligatoria');
        if (!TIPOS_COSTO.includes(tipo)) return fallo(res, 400, `Tipo inválido. Valores: ${TIPOS_COSTO.join(', ')}`);
        if (monto === null || monto <= 0) return fallo(res, 400, 'El monto debe ser mayor a 0');

        const result = await db.query(
            `INSERT INTO costos_siembra (siembra_id, fecha, tipo, descripcion, proveedor, ha, monto, creado_por)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [siembraId, body.fecha, tipo, texto(body.descripcion) || null, texto(body.proveedor) || null,
             numeroOrNull(body.ha), monto, req.usuario.id]
        );
        res.status(201).json({ success: true, data: result.rows[0] });
    } catch (error) {
        if (error.code === '23503') return fallo(res, 400, 'La siembra indicada no existe');
        console.error('[campanias] POST /siembras/:id/costos:', error.message);
        fallo(res, 500, 'Error al registrar el costo');
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// RENTABILIDAD (v_margen_por_siembra, ya calculada en la base de datos)
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/rentabilidad', requirePermiso(PERMISOS.RENTABILIDAD_VER), async (req, res) => {
    try {
        const condiciones = [];
        const valores = [];
        if (req.query.campania_id) {
            valores.push(req.query.campania_id);
            condiciones.push(`siembra_id IN (SELECT id FROM siembras WHERE campania_id = $${valores.length})`);
        }
        const result = await db.query(
            `SELECT * FROM v_margen_por_siembra
             ${condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : ''}
             ORDER BY campania DESC, lote`,
            valores
        );
        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('[campanias] GET /rentabilidad:', error.message);
        fallo(res, 500, 'Error al calcular la rentabilidad');
    }
});

module.exports = router;

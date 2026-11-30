/**
 * RUTAS: COSECHA — ÓRDENES DE CARGA - ERP LaSierra360
 *
 * GET  /api/cosecha/ordenes-carga         — lista (filtros: estado, cultivo, desde, hasta)
 * GET  /api/cosecha/ordenes-carga/:id     — detalle (con las correcciones registradas)
 * POST /api/cosecha/ordenes-carga         — crear (borrador o completa)
 * PUT  /api/cosecha/ordenes-carga/:id     — actualizar. Una orden completa se puede corregir
 *                                            indicando el motivo: queda registrado qué cambió
 * GET  /api/cosecha/reporte.pdf | .xlsx    — reporte con filtros para contabilidad
 */

const express = require('express');
const { requireAuth } = require('../middlewares/auth');
const db = require('../config/database');

const router = express.Router();

/**
 * Campos de la Orden de Carga: columna, tipo (s texto, n número, d fecha, t hora) y
 * nombre para el registro de correcciones. Crear, editar y comparar usan esta lista.
 */
const CAMPOS = [
    ['nro_orden', 'n', 'N° de orden'], ['fecha_despacho', 'd', 'Fecha de despacho'], ['hora_despacho', 't', 'Hora de despacho'],
    ['origen', 's', 'Origen'], ['nro_camion', 'n', 'N° de camión'],
    ['transportadora', 's', 'Transportadora'], ['tipo_camion', 's', 'Tipo de camión'], ['placa', 's', 'Placa'],
    ['nombre_chofer', 's', 'Chofer'], ['ci_chofer', 's', 'C.I. del chofer'], ['tel_chofer', 's', 'Teléfono del chofer'], ['codigo_precinto', 's', 'Precinto'],
    ['cultivo', 's', 'Cultivo'], ['lotes_cosechados', 's', 'Lotes cosechados'], ['ha_cosechadas', 'n', 'Ha cosechadas'], ['pct_llenado', 'n', '% de llenado'],
    ['peso_tara_campo', 'n', 'Tara en campo'], ['humedad', 'n', 'Humedad'], ['peso_neto_campo', 'n', 'Neto en campo'], ['impurezas', 'n', 'Impurezas'],
    ['uso_propio_tn', 'n', 'Uso propio (t)'], ['uso_propio_destino', 's', 'Uso propio para'],
    ['silo_destino', 's', 'Silo destino'], ['cliente', 's', 'Cliente'], ['nombre_propietario', 's', 'Propietario'], ['codigo_propietario', 's', 'Código de propietario'],
    ['nota', 's', 'Nota'],
    ['fecha_balanza', 'd', 'Fecha de balanza'], ['hora_balanza', 't', 'Hora de balanza'],
    ['peso_tara_balanza', 'n', 'Tara en balanza'], ['peso_bruto_balanza', 'n', 'Bruto en balanza'], ['peso_neto_balanza', 'n', 'Neto en balanza'],
    ['fecha_recepcion_industria', 'd', 'Fecha de recepción'], ['hora_llegada_industria', 't', 'Hora de llegada'], ['nro_guia_recepcion', 's', 'N° de guía'],
    ['peso_bruto_industria', 'n', 'Bruto en industria'], ['peso_neto_industria', 'n', 'Neto en industria'], ['peso_liquido_industria', 'n', 'Peso líquido']
];
const NOMBRE_CAMPO = Object.fromEntries(CAMPOS.map(([c, , n]) => [c, n]));

/** Valor limpio de un campo: '' y vacíos → null; números como número; horas HH:MM */
function valor(tipo, v) {
    if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) return null;
    if (tipo === 'n') { const x = Number(v); return Number.isFinite(x) ? x : null; }
    if (tipo === 'd') return String(v).slice(0, 10);
    if (tipo === 't') return String(v).slice(0, 5);
    return String(v).trim();
}

function datosDe(body) {
    const d = {};
    for (const [c, tipo] of CAMPOS) d[c] = valor(tipo, body[c]);
    if (d.uso_propio_destino && !['semilla', 'industria'].includes(d.uso_propio_destino)) d.uso_propio_destino = null;
    if (!d.uso_propio_tn) d.uso_propio_destino = null;
    return d;
}

/** Lo mínimo para que una orden quede completa */
function faltantes(d) {
    const f = [];
    if (!d.fecha_despacho) f.push('Fecha de despacho');
    if (!d.placa) f.push('Placa');
    if (!d.nombre_chofer) f.push('Chofer');
    if (!d.lotes_cosechados) f.push('Lotes cosechados');
    if (!d.cultivo) f.push('Cultivo');
    if (!d.silo_destino) f.push('Silo destino');
    if (d.uso_propio_tn && !d.uso_propio_destino) f.push('Uso propio: semilla o industria');
    return f;
}

const quien = (req) => (req.usuario && (req.usuario.nombre_completo || req.usuario.username)) || '';

// ── Listar
router.get('/ordenes-carga', requireAuth, async (req, res) => {
    try {
        const { estado, cultivo, desde, hasta } = req.query;
        const conds = [], params = [];
        let i = 1;
        if (estado)  { conds.push(`estado = $${i++}`);                   params.push(estado); }
        if (cultivo) { conds.push(`cultivo ILIKE $${i++}`);              params.push('%' + cultivo + '%'); }
        if (desde)   { conds.push(`fecha_despacho >= $${i++}`);          params.push(desde); }
        if (hasta)   { conds.push(`fecha_despacho <= $${i++}`);          params.push(hasta); }

        const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
        const result = await db.query(
            `SELECT oc.*, (SELECT count(*)::int FROM ordenes_carga_cambios c WHERE c.orden_id = oc.id) AS correcciones
               FROM ordenes_carga oc ${where} ORDER BY id DESC`, params);
        res.json({ ordenes: result.rows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ── Detalle (con las correcciones registradas)
router.get('/ordenes-carga/:id', requireAuth, async (req, res) => {
    try {
        const result = await db.query(`SELECT * FROM ordenes_carga WHERE id = $1`, [req.params.id]);
        if (!result.rows.length) return res.status(404).json({ error: 'No encontrada' });
        const cambios = (await db.query(
            `SELECT usuario, motivo, cambios, to_char(created_at AT TIME ZONE 'America/La_Paz', 'DD/MM/YYYY HH24:MI') AS cuando
               FROM ordenes_carga_cambios WHERE orden_id = $1 ORDER BY id DESC`, [req.params.id])).rows
            .map(c => ({ ...c, campos: Object.entries(c.cambios).map(([campo, [antes, despues]]) => ({ campo: NOMBRE_CAMPO[campo] || campo, antes, despues })) }));
        res.json({ orden: result.rows[0], cambios });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ── Crear
router.post('/ordenes-carga', requireAuth, async (req, res) => {
    try {
        const d = datosDe(req.body || {});
        const estado = req.body.estado === 'completa' ? 'completa' : 'borrador';
        if (estado === 'completa') {
            const f = faltantes(d);
            if (f.length) return res.status(400).json({ error: 'Faltan campos obligatorios: ' + f.join(', ') });
            if (d.nro_orden) {
                const dup = await db.query(`SELECT id FROM ordenes_carga WHERE nro_orden = $1 AND estado = 'completa'`, [d.nro_orden]);
                if (dup.rows.length) return res.status(409).json({ error: 'Ya existe una orden completa con ese N° de orden.' });
            }
        }
        const columnas = CAMPOS.map(([c]) => c);
        const result = await db.query(
            `INSERT INTO ordenes_carga (estado, creado_por, ${columnas.join(', ')})
             VALUES ($1, $2, ${columnas.map((_, i) => '$' + (i + 3)).join(', ')}) RETURNING id`,
            [estado, req.user?.id || null, ...columnas.map(c => d[c])]);
        res.status(201).json({ ok: true, id: result.rows[0].id });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ── Actualizar: un borrador libremente; una orden completa, con motivo y registro de lo que cambió
router.put('/ordenes-carga/:id', requireAuth, async (req, res) => {
    const client = await db.getClient();
    try {
        const id = req.params.id;
        await client.query('BEGIN');
        const actual = (await client.query(`SELECT * FROM ordenes_carga WHERE id = $1 FOR UPDATE`, [id])).rows[0];
        if (!actual) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'No encontrada' }); }

        const d = datosDe(req.body || {});
        const completa = actual.estado === 'completa';
        // Una orden completa sigue completa; un borrador pasa a completa al confirmarlo
        const estado = completa || req.body.estado === 'completa' ? 'completa' : 'borrador';
        if (estado === 'completa') {
            const f = faltantes(d);
            if (f.length) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Faltan campos obligatorios: ' + f.join(', ') }); }
            if (d.nro_orden) {
                const dup = await client.query(`SELECT id FROM ordenes_carga WHERE nro_orden = $1 AND estado = 'completa' AND id <> $2`, [d.nro_orden, id]);
                if (dup.rows.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Ya existe otra orden completa con ese N° de orden.' }); }
            }
        }

        // Corrección de una orden ya confirmada: qué cambió (antes → después) y por qué
        let cambios = null;
        if (completa) {
            const motivo = String(req.body.motivo_edicion || '').trim();
            if (!motivo) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Escriba el motivo de la corrección (queda registrado).' }); }
            cambios = {};
            for (const [c, tipo] of CAMPOS) {
                const antes = valor(tipo, actual[c] instanceof Date ? actual[c].toLocaleDateString('en-CA') : actual[c]);
                if (String(antes ?? '') !== String(d[c] ?? '')) cambios[c] = [antes, d[c]];
            }
            if (!Object.keys(cambios).length) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'No hay cambios para guardar.' }); }
            await client.query(`INSERT INTO ordenes_carga_cambios (orden_id, usuario, motivo, cambios) VALUES ($1, $2, $3, $4)`,
                [id, quien(req) || null, motivo.slice(0, 1000), JSON.stringify(cambios)]);
        }

        const columnas = CAMPOS.map(([c]) => c);
        await client.query(
            `UPDATE ordenes_carga SET estado = $1, ${columnas.map((c, i) => `${c} = $${i + 2}`).join(', ')}, fecha_modificacion = NOW()
              WHERE id = $${columnas.length + 2}`,
            [estado, ...columnas.map(c => d[c]), id]);
        await client.query('COMMIT');
        res.json({ ok: true, cambios: cambios ? Object.keys(cambios).length : undefined });
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: e.message });
    } finally {
        client.release();
    }
});

// ── Reportes para contabilidad (PDF y Excel)
// ?desde&hasta&estado&cultivo&destino&transportadora&placa&lote&orden&secciones
const CosechaReporteService = require('../services/CosechaReporteService');
const CosechaReportePdfService = require('../services/CosechaReportePdfService');
const reporte = (fn) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (e) {
        if (e instanceof CosechaReporteService.ErrorReporte) return res.status(e.status).json({ success: false, error: e.message });
        console.error('Cosecha / reporte:', e.message);
        res.status(500).json({ success: false, error: 'No se pudo generar el reporte' });
    }
};

router.get('/reporte.pdf', requireAuth, reporte(async (req, res) => {
    const { buffer, nombre } = await CosechaReportePdfService.generar(req.query, quien(req));
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}"`, 'Content-Length': buffer.length });
    res.send(buffer);
}));

router.get('/reporte.xlsx', requireAuth, reporte(async (req, res) => {
    const { buffer, nombre } = await CosechaReporteService.excel(req.query, quien(req));
    res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${nombre}"`,
        'Content-Length': buffer.length
    });
    res.send(buffer);
}));

function createCosechaRoutes() {
    return router;
}

module.exports = createCosechaRoutes;

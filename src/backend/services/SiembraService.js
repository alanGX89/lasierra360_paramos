/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SIEMBRA — Control de Siembra (RV.FPRO.03.1) · Procedimiento RV.PPRO.04
 * ═══════════════════════════════════════════════════════════════════════════════
 * Una siembra = un lote + cultivo + variedad en una campaña (un lote puede tener
 * dos variedades). Lo que calcula solo, igual que el Excel:
 *   DDS                       hoy − fecha de siembra inicial
 *   Fecha estimada de cosecha siembra final + ciclo de la variedad + 5 días
 *   Ha a cosechar             ha sembradas − ha perdidas
 *   Avance                    ha sembradas ÷ ha planificadas (o habilitadas)
 * Requisito previo (RV.PPRO.04): el lote liberado en Preparación del Área; si no lo
 * está, se registra igual con el motivo, que queda a la vista.
 * Tablas: siembras (ampliada en la migración 038), siembras_avance, variedades.
 */
'use strict';

const XLSX = require('xlsx');
const db = require('../config/database');
const { ErrorProduccion, texto, numero, entero, fechaValida, hoyBolivia, sumarDias, diasEntre, n2, cicloDeCultivo } = require('./ProduccionComun');

const USOS = ['grano', 'semilla'];
const ESTADOS = ['planificado', 'sembrado', 'cosechado', 'perdido'];
const ESTADOS_CULTIVO = ['Momento siembra', 'Emergencia', 'Vegetativo', 'Floración', 'Llenado de grano', 'Madurez fisiológica', 'Listo para cosecha', 'Cosechado', 'Perdido'];
const DIAS_EXTRA_COSECHA = 5;

const COLUMNAS = `
    s.id, s.lote_id, lm.nombre AS lote, lm.area_ha AS lote_area_ha, g.nombre AS bloque,
    s.campania_id, c.codigo AS campania, s.cultivo, s.variedad, s.uso, s.estado, s.estado_cultivo,
    s.area_habilitada, s.area_ha, s.fecha_siembra::text AS fecha_siembra, s.fecha_siembra_final::text AS fecha_siembra_final,
    s.ciclo_dias, v.ciclo_dias AS ciclo_variedad, s.ha_perdidas, s.ha_cosechadas, s.fecha_cosecha::text AS fecha_cosecha,
    s.rendimiento_tn, s.densidad, s.densidad_sem_m, s.dosis_kg_ha, s.distancia_surcos_cm, s.profundidad_cm,
    s.semilla_categoria, s.semilla_lote, s.semilla_kg, s.sembradora, s.responsable, s.clima, s.incidentes,
    s.observaciones, s.preparacion_id, s.sin_liberacion_motivo, s.origen,
    p.estado AS preparacion_estado, p.numero AS preparacion_numero,
    (SELECT count(*)::int FROM siembras_avance a WHERE a.siembra_id = s.id) AS dias_avance,
    s.created_at, s.updated_at`;

const DESDE = `
    FROM siembras s
    JOIN lotes_mapa lm ON lm.id = s.lote_id
    LEFT JOIN grupos_lotes g ON g.id = lm.grupo_id
    JOIN campanias c ON c.id = s.campania_id
    LEFT JOIN variedades v ON upper(v.cultivo) = upper(s.cultivo) AND upper(v.nombre) = upper(s.variedad)
    LEFT JOIN preparaciones p ON p.id = s.preparacion_id`;

/** Fase que corresponde por los DDS cuando nadie anotó el estado del cultivo */
function faseSugerida(dds, ciclo) {
    if (dds === null) return null;
    const f = dds / ciclo;
    if (dds < 8) return 'Momento siembra';
    if (dds < 15) return 'Emergencia';
    if (f < 0.45) return 'Vegetativo';
    if (f < 0.65) return 'Floración';
    if (f < 0.85) return 'Llenado de grano';
    if (f < 1) return 'Madurez fisiológica';
    return 'Listo para cosecha';
}

/** Agrega a la fila lo que se calcula: ciclo, DDS, fecha estimada de cosecha, ha a cosechar */
function calcular(s, hoy = hoyBolivia()) {
    const ciclo = s.ciclo_dias || s.ciclo_variedad || cicloDeCultivo(s.cultivo);
    const ha = s.area_ha === null || s.area_ha === undefined ? null : Number(s.area_ha);
    const final = s.fecha_siembra_final || s.fecha_siembra;
    const terminado = ['cosechado', 'perdido'].includes(s.estado);
    const hasta = terminado && s.fecha_cosecha ? s.fecha_cosecha : hoy;
    const dds = s.fecha_siembra ? Math.max(0, diasEntre(s.fecha_siembra, hasta)) : null;
    const estimada = final ? sumarDias(final, ciclo + DIAS_EXTRA_COSECHA) : null;
    return {
        ...s,
        ciclo,
        ciclo_origen: s.ciclo_dias ? 'siembra' : (s.ciclo_variedad ? 'variedad' : 'cultivo'),
        dds,
        fecha_estimada_cosecha: estimada,
        dias_para_cosecha: estimada && !terminado ? diasEntre(hoy, estimada) : null,
        ha_a_cosechar: ha === null ? null : n2(ha - Number(s.ha_perdidas || 0)),
        estado_cultivo_mostrado: s.estado_cultivo || (terminado ? (s.estado === 'cosechado' ? 'Cosechado' : 'Perdido') : faseSugerida(dds, ciclo)),
        estado_cultivo_auto: !s.estado_cultivo,
        sin_liberar: !s.preparacion_id || s.preparacion_estado !== 'liberada'
    };
}

class SiembraService {
    static get USOS() { return USOS; }
    static get ESTADOS_CULTIVO() { return ESTADOS_CULTIVO; }
    static get calcular() { return calcular; }

    // ── Variedades (ciclo de cada una) ──────────────────────────────────────
    static async variedades() {
        return (await db.query('SELECT * FROM variedades ORDER BY activo DESC, cultivo, nombre')).rows;
    }

    static async guardarVariedad(id, b) {
        const cultivo = texto(b.cultivo, 50), nombre = texto(b.nombre, 100), ciclo = entero(b.ciclo_dias);
        if (!cultivo || !nombre) throw new ErrorProduccion(400, 'Indique el cultivo y el nombre de la variedad');
        if (!ciclo || ciclo < 30 || ciclo > 400) throw new ErrorProduccion(400, 'El ciclo debe estar entre 30 y 400 días');
        const activo = b.activo === undefined ? true : !(b.activo === false || b.activo === 'false');
        try {
            if (id) {
                const r = await db.query('UPDATE variedades SET cultivo=$1, nombre=$2, ciclo_dias=$3, activo=$4 WHERE id=$5 RETURNING *', [cultivo, nombre, ciclo, activo, id]);
                if (!r.rows.length) throw new ErrorProduccion(404, 'Variedad no encontrada');
                return r.rows[0];
            }
            return (await db.query('INSERT INTO variedades (cultivo, nombre, ciclo_dias, activo) VALUES ($1,$2,$3,$4) RETURNING *', [cultivo, nombre, ciclo, activo])).rows[0];
        } catch (e) {
            if (e.code === '23505') throw new ErrorProduccion(400, `Ya existe la variedad ${nombre} de ${cultivo}`);
            throw e;
        }
    }

    // ── Consultas ────────────────────────────────────────────────────────────
    static async listar({ campania_id, lote_id } = {}) {
        const cond = [], val = [];
        if (campania_id) { val.push(campania_id); cond.push(`s.campania_id = $${val.length}`); }
        if (lote_id) { val.push(lote_id); cond.push(`s.lote_id = $${val.length}`); }
        const filas = (await db.query(`SELECT ${COLUMNAS} ${DESDE} ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''}
            ORDER BY g.nombre NULLS LAST, lm.nombre, s.variedad`, val)).rows;
        const hoy = hoyBolivia();
        return filas.map(s => calcular(s, hoy));
    }

    static async detalle(id) {
        const s = (await db.query(`SELECT ${COLUMNAS} ${DESDE} WHERE s.id = $1`, [id])).rows[0];
        if (!s) throw new ErrorProduccion(404, 'Siembra no encontrada');
        const avance = (await db.query(
            `SELECT id, fecha::text AS fecha, ha, observacion, registrado_por FROM siembras_avance WHERE siembra_id = $1 ORDER BY fecha, id`, [id])).rows;
        return { ...calcular(s), avance };
    }

    /**
     * Hoja "Resumen" del RV.FPRO.03.1: totales y por variedad, contra lo planificado;
     * avisos para el día (cosechas cercanas, lotes sin liberar, liberados sin sembrar).
     */
    static async resumen(campaniaId) {
        if (!campaniaId) throw new ErrorProduccion(400, 'Elija la campaña');
        const siembras = await this.listar({ campania_id: campaniaId });
        const plan = (await db.query(
            `SELECT pl.variedad, pl.cultivo, pl.lote_id, lm.nombre AS lote, pl.area_ha
               FROM plan_lotes pl JOIN planes_campania pc ON pc.id = pl.plan_id JOIN lotes_mapa lm ON lm.id = pl.lote_id
              WHERE pc.campania_id = $1`, [campaniaId])).rows;
        const liberadosSinSembrar = (await db.query(
            `SELECT p.id, p.numero, lm.nombre AS lote, coalesce(p.lib_area_habilitada, p.area_ha) AS ha, p.liberado_en
               FROM preparaciones p JOIN lotes_mapa lm ON lm.id = p.lote_id
              WHERE p.campania_id = $1 AND p.estado = 'liberada'
                AND NOT EXISTS (SELECT 1 FROM siembras s WHERE s.campania_id = p.campania_id AND s.lote_id = p.lote_id)
              ORDER BY lm.nombre`, [campaniaId])).rows;

        const clave = (cultivo, variedad) => `${String(cultivo || '').toUpperCase()}|${String(variedad || 'SIN VARIEDAD').toUpperCase()}`;
        const grupos = new Map();
        const grupo = (cultivo, variedad) => {
            const k = clave(cultivo, variedad);
            if (!grupos.has(k)) grupos.set(k, { cultivo, variedad: variedad || 'Sin variedad', ha_plan: 0, ha_habilitada: 0, ha_sembrada: 0, ha_perdida: 0, ha_cosechada: 0, lotes: 0, lotes_plan: 0 });
            return grupos.get(k);
        };
        for (const p of plan) { const g = grupo(p.cultivo, p.variedad); g.ha_plan += Number(p.area_ha || 0); g.lotes_plan += 1; }
        for (const s of siembras) {
            const g = grupo(s.cultivo, s.variedad);
            g.lotes += 1;
            g.ha_habilitada += Number(s.area_habilitada || 0);
            g.ha_sembrada += Number(s.area_ha || 0);
            g.ha_perdida += Number(s.ha_perdidas || 0);
            g.ha_cosechada += Number(s.ha_cosechadas || 0);
        }
        const porVariedad = [...grupos.values()].map(g => {
            const base = g.ha_plan || g.ha_habilitada;
            return { ...g, ha_plan: n2(g.ha_plan), ha_habilitada: n2(g.ha_habilitada), ha_sembrada: n2(g.ha_sembrada), ha_perdida: n2(g.ha_perdida), ha_cosechada: n2(g.ha_cosechada),
                avance_pct: base ? n2(g.ha_sembrada / base * 100) : null, cosecha_pct: g.ha_sembrada ? n2(g.ha_cosechada / g.ha_sembrada * 100) : null };
        }).sort((a, b) => b.ha_sembrada - a.ha_sembrada || b.ha_plan - a.ha_plan);

        const tot = porVariedad.reduce((t, g) => {
            for (const k of ['ha_plan', 'ha_habilitada', 'ha_sembrada', 'ha_perdida', 'ha_cosechada', 'lotes']) t[k] += g[k];
            return t;
        }, { ha_plan: 0, ha_habilitada: 0, ha_sembrada: 0, ha_perdida: 0, ha_cosechada: 0, lotes: 0 });
        const base = tot.ha_plan || tot.ha_habilitada;
        const totales = {
            ...Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, k === 'lotes' ? v : n2(v)])),
            ha_pendiente: n2(Math.max(0, tot.ha_sembrada - tot.ha_perdida - tot.ha_cosechada)),
            avance_pct: base ? n2(tot.ha_sembrada / base * 100) : null,
            cosecha_pct: tot.ha_sembrada ? n2(tot.ha_cosechada / tot.ha_sembrada * 100) : null
        };

        const activas = siembras.filter(s => !['cosechado', 'perdido'].includes(s.estado));
        const sembradoLotes = new Set(siembras.map(s => s.lote_id));
        const alertas = {
            cosecha_cercana: activas.filter(s => s.dias_para_cosecha !== null && s.dias_para_cosecha <= 15)
                .sort((a, b) => a.dias_para_cosecha - b.dias_para_cosecha)
                .map(s => ({ id: s.id, lote: s.lote, variedad: s.variedad, fecha: s.fecha_estimada_cosecha, dias: s.dias_para_cosecha, dds: s.dds })),
            sin_liberar: siembras.filter(s => s.sin_liberar).map(s => ({ id: s.id, lote: s.lote, variedad: s.variedad, motivo: s.sin_liberacion_motivo })),
            sin_hectareas: siembras.filter(s => s.area_ha === null || s.area_ha === undefined).map(s => ({ id: s.id, lote: s.lote, variedad: s.variedad })),
            sin_fecha: siembras.filter(s => !s.fecha_siembra && s.estado !== 'planificado').map(s => ({ id: s.id, lote: s.lote, variedad: s.variedad })),
            liberados_sin_sembrar: liberadosSinSembrar,
            plan_sin_sembrar: plan.filter(p => !sembradoLotes.has(p.lote_id)).map(p => ({ lote: p.lote, variedad: p.variedad, ha: Number(p.area_ha) }))
        };
        return { totales, por_variedad: porVariedad, alertas, hay_plan: plan.length > 0 };
    }

    // ── Registrar y corregir ─────────────────────────────────────────────────
    static _datos(b) {
        const uso = texto(b.uso, 20);
        const d = {
            cultivo: texto(b.cultivo, 50), variedad: texto(b.variedad, 100),
            uso: uso && USOS.includes(uso.toLowerCase()) ? uso.toLowerCase() : null,
            area_habilitada: numero(b.area_habilitada), area_ha: numero(b.area_ha),
            fecha_siembra: fechaValida(b.fecha_siembra), fecha_siembra_final: fechaValida(b.fecha_siembra_final),
            ciclo_dias: entero(b.ciclo_dias), estado_cultivo: texto(b.estado_cultivo, 40),
            ha_perdidas: numero(b.ha_perdidas), ha_cosechadas: numero(b.ha_cosechadas), fecha_cosecha: fechaValida(b.fecha_cosecha),
            densidad: texto(b.densidad, 50), densidad_sem_m: numero(b.densidad_sem_m), dosis_kg_ha: numero(b.dosis_kg_ha),
            distancia_surcos_cm: numero(b.distancia_surcos_cm), profundidad_cm: numero(b.profundidad_cm),
            semilla_categoria: texto(b.semilla_categoria, 60), semilla_lote: texto(b.semilla_lote, 80), semilla_kg: numero(b.semilla_kg),
            sembradora: texto(b.sembradora, 150), responsable: texto(b.responsable, 150), clima: texto(b.clima, 200),
            incidentes: texto(b.incidentes, 2000), observaciones: texto(b.observaciones, 2000),
            sin_liberacion_motivo: texto(b.sin_liberacion_motivo, 1000)
        };
        if (!d.cultivo) throw new ErrorProduccion(400, 'Indique el cultivo');
        if (d.fecha_siembra && d.fecha_siembra_final && d.fecha_siembra_final < d.fecha_siembra) throw new ErrorProduccion(400, 'La siembra final no puede ser antes que la inicial');
        if (d.ciclo_dias !== null && (d.ciclo_dias < 30 || d.ciclo_dias > 400)) throw new ErrorProduccion(400, 'El ciclo debe estar entre 30 y 400 días');
        for (const k of ['area_habilitada', 'area_ha', 'ha_perdidas', 'ha_cosechadas']) {
            if (d[k] !== null && d[k] < 0) throw new ErrorProduccion(400, 'Las hectáreas no pueden ser negativas');
        }
        if (d.area_ha !== null && d.area_habilitada !== null && d.area_ha > d.area_habilitada * 1.05) {
            throw new ErrorProduccion(400, `Se sembró más (${d.area_ha} ha) que el área habilitada (${d.area_habilitada} ha). Revise los números.`);
        }
        if (d.ha_perdidas !== null && d.area_ha !== null && d.ha_perdidas > d.area_ha) throw new ErrorProduccion(400, 'Las ha perdidas no pueden superar las sembradas');
        if (d.estado_cultivo && !ESTADOS_CULTIVO.includes(d.estado_cultivo)) d.estado_cultivo = null;
        return d;
    }

    /** Preparación liberada del lote en la campaña (o la última, si no hay liberada) */
    static async _preparacion(client, campaniaId, loteId) {
        return (await client.query(
            `SELECT id, estado, coalesce(lib_area_habilitada, area_ha) AS area FROM preparaciones
              WHERE campania_id = $1 AND lote_id = $2 AND estado <> 'anulada'
              ORDER BY (estado = 'liberada') DESC, id DESC LIMIT 1`, [campaniaId, loteId])).rows[0] || null;
    }

    static async crear(b, usuario) {
        const loteId = entero(b.lote_id), campaniaId = entero(b.campania_id);
        if (!loteId) throw new ErrorProduccion(400, 'Elija el lote');
        if (!campaniaId) throw new ErrorProduccion(400, 'Elija la campaña');
        const d = this._datos(b);
        const estado = ESTADOS.includes(b.estado) ? b.estado : (d.fecha_siembra || d.area_ha ? 'sembrado' : 'planificado');
        const prep = await this._preparacion(db, campaniaId, loteId);
        const liberado = prep && prep.estado === 'liberada';
        if (!liberado && estado !== 'planificado' && !d.sin_liberacion_motivo) {
            throw new ErrorProduccion(400, 'El lote no está liberado en Preparación del Área. Escriba por qué se siembra igual (queda registrado).');
        }
        if (d.area_habilitada === null && liberado && prep.area !== null) d.area_habilitada = Number(prep.area);
        try {
            const cols = Object.keys(d);
            const r = await db.query(
                `INSERT INTO siembras (lote_id, campania_id, estado, preparacion_id, origen, creado_por, ${cols.join(', ')})
                 VALUES ($1, $2, $3, $4, $5, $6, ${cols.map((_, i) => '$' + (i + 7)).join(', ')}) RETURNING id`,
                [loteId, campaniaId, estado, prep ? prep.id : null, texto(b.origen, 40) || 'sistema', usuario.id || null, ...cols.map(c => d[c])]);
            return this.detalle(r.rows[0].id);
        } catch (e) {
            if (e.code === '23505') throw new ErrorProduccion(400, `Ese lote ya tiene una siembra de ${d.cultivo}${d.variedad ? ' ' + d.variedad : ''} en esta campaña. Edítela en vez de crear otra.`);
            if (e.code === '23503') throw new ErrorProduccion(400, 'El lote o la campaña indicados no existen');
            throw e;
        }
    }

    static async editar(id, b, usuario) {
        const actual = (await db.query('SELECT * FROM siembras WHERE id = $1', [id])).rows[0];
        if (!actual) throw new ErrorProduccion(404, 'Siembra no encontrada');
        const d = this._datos({ ...actual, ...b, fecha_siembra: b.fecha_siembra !== undefined ? b.fecha_siembra : actual.fecha_siembra && actual.fecha_siembra.toLocaleDateString('en-CA'),
            fecha_siembra_final: b.fecha_siembra_final !== undefined ? b.fecha_siembra_final : actual.fecha_siembra_final && actual.fecha_siembra_final.toLocaleDateString('en-CA'),
            fecha_cosecha: b.fecha_cosecha !== undefined ? b.fecha_cosecha : actual.fecha_cosecha && actual.fecha_cosecha.toLocaleDateString('en-CA') });
        let estado = ESTADOS.includes(b.estado) ? b.estado : actual.estado;
        if (estado === 'planificado' && (d.fecha_siembra || d.area_ha)) estado = 'sembrado';
        const prep = await this._preparacion(db, actual.campania_id, actual.lote_id);
        if ((!prep || prep.estado !== 'liberada') && estado !== 'planificado' && !d.sin_liberacion_motivo) {
            throw new ErrorProduccion(400, 'El lote no está liberado en Preparación del Área. Escriba por qué se siembra igual (queda registrado).');
        }
        try {
            const cols = Object.keys(d);
            await db.query(
                `UPDATE siembras SET estado = $1, preparacion_id = $2, actualizado_por = $3, updated_at = NOW(),
                        ${cols.map((c, i) => `${c} = $${i + 4}`).join(', ')}
                  WHERE id = $${cols.length + 4}`,
                [estado, prep ? prep.id : actual.preparacion_id, usuario.id || null, ...cols.map(c => d[c]), id]);
        } catch (e) {
            if (e.code === '23505') throw new ErrorProduccion(400, 'Ya existe otra siembra con ese cultivo y variedad en el lote');
            throw e;
        }
        return this.detalle(id);
    }

    // ── Avance diario (ha sembradas por día) ─────────────────────────────────
    // Cada día suma sus ha al área sembrada (que pudo empezar cargada a mano) y estira
    // la siembra inicial y final hasta esa fecha.

    static async registrarAvance(siembraId, b, quien) {
        const fecha = fechaValida(b.fecha) || hoyBolivia();
        const ha = numero(b.ha);
        if (!ha || ha <= 0) throw new ErrorProduccion(400, 'Indique las hectáreas sembradas ese día');
        if (fecha > hoyBolivia()) throw new ErrorProduccion(400, 'La fecha no puede ser futura');
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            const s = (await client.query('SELECT id, area_ha, area_habilitada, preparacion_id, sin_liberacion_motivo, campania_id, lote_id FROM siembras WHERE id = $1 FOR UPDATE', [siembraId])).rows[0];
            if (!s) throw new ErrorProduccion(404, 'Siembra no encontrada');
            const prep = await this._preparacion(client, s.campania_id, s.lote_id);
            if ((!prep || prep.estado !== 'liberada') && !s.sin_liberacion_motivo) {
                throw new ErrorProduccion(400, 'El lote no está liberado. Edite la siembra y escriba por qué se siembra igual antes de cargar el avance.');
            }
            const total = n2(Number(s.area_ha || 0) + ha);
            if (s.area_habilitada !== null && total > Number(s.area_habilitada) * 1.05) {
                throw new ErrorProduccion(400, `Con este día se llegaría a ${total} ha y el área habilitada es ${Number(s.area_habilitada)} ha.`);
            }
            await client.query('INSERT INTO siembras_avance (siembra_id, fecha, ha, observacion, registrado_por) VALUES ($1,$2,$3,$4,$5)',
                [siembraId, fecha, ha, texto(b.observacion, 300), quien]);
            await client.query(
                `UPDATE siembras SET area_ha = $1,
                        fecha_siembra = CASE WHEN fecha_siembra IS NULL OR fecha_siembra > $2::date THEN $2::date ELSE fecha_siembra END,
                        fecha_siembra_final = CASE WHEN fecha_siembra_final IS NULL OR fecha_siembra_final < $2::date THEN $2::date ELSE fecha_siembra_final END,
                        estado = CASE WHEN estado = 'planificado' THEN 'sembrado' ELSE estado END, updated_at = NOW()
                  WHERE id = $3`, [total, fecha, siembraId]);
            await client.query('COMMIT');
        } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
        return this.detalle(siembraId);
    }

    static async borrarAvance(avanceId) {
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            const a = (await client.query('DELETE FROM siembras_avance WHERE id = $1 RETURNING siembra_id, ha', [avanceId])).rows[0];
            if (!a) throw new ErrorProduccion(404, 'Registro no encontrado');
            const s = (await client.query('SELECT area_ha FROM siembras WHERE id = $1 FOR UPDATE', [a.siembra_id])).rows[0];
            const resta = n2(Math.max(0, Number(s.area_ha || 0) - Number(a.ha)));
            const t = (await client.query(
                `SELECT count(*)::int AS n, coalesce(sum(ha), 0) AS ha, min(fecha)::text AS ini, max(fecha)::text AS fin FROM siembras_avance WHERE siembra_id = $1`, [a.siembra_id])).rows[0];
            if (t.n && n2(t.ha) === resta) {
                // Todo el área salió del avance diario: las fechas vuelven a ser las del primer y último día que quedan
                await client.query('UPDATE siembras SET area_ha = $1, fecha_siembra = $2, fecha_siembra_final = $3, updated_at = NOW() WHERE id = $4', [resta, t.ini, t.fin, a.siembra_id]);
            } else if (!t.n && resta === 0) {
                await client.query('UPDATE siembras SET area_ha = NULL, fecha_siembra = NULL, fecha_siembra_final = NULL, updated_at = NOW() WHERE id = $1', [a.siembra_id]);
            } else {
                await client.query('UPDATE siembras SET area_ha = $1, updated_at = NOW() WHERE id = $2', [resta || null, a.siembra_id]);
            }
            await client.query('COMMIT');
            return this.detalle(a.siembra_id);
        } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    }

    // ── Excel del Control de Siembra (mismas columnas que el RV.FPRO.03.1) ───
    static async excel(campaniaId, quien) {
        const camp = (await db.query('SELECT codigo, nombre FROM campanias WHERE id = $1', [campaniaId])).rows[0];
        if (!camp) throw new ErrorProduccion(404, 'Campaña no encontrada');
        const filas = await this.listar({ campania_id: campaniaId });
        const r = await this.resumen(campaniaId);
        const f = (x) => (x ? x.split('-').reverse().join('/') : '');
        const hoja = [
            ['CONTROL DE SIEMBRA — RV.FPRO.03.1'], [`Campaña: ${camp.codigo} · ${camp.nombre}`], [`Generado por ${quien} el ${f(hoyBolivia())}`], [],
            ['Propiedad', 'Bloque', 'Lote', 'Área habilitada (ha)', 'Cultivo', 'Uso', 'Variedad', 'Área sembrada (ha)', 'Siembra inicial', 'Siembra final',
             'Ciclo (días)', 'DDS', 'Fecha estimada de cosecha', 'Estado del cultivo', 'Ha perdidas', 'Ha a cosechar', 'Fecha real de cosecha', 'Ha cosechadas',
             'Semilla (kg)', 'Lote de semilla', 'Densidad', 'Sembradora', 'Lote liberado', 'Observaciones']
        ];
        for (const s of filas) {
            hoja.push(['Río Verde', s.bloque || '', s.lote, s.area_habilitada === null ? '' : Number(s.area_habilitada), s.cultivo, s.uso || '', s.variedad || '',
                s.area_ha === null ? '' : Number(s.area_ha), f(s.fecha_siembra), f(s.fecha_siembra_final), s.ciclo, s.dds === null ? '' : s.dds, f(s.fecha_estimada_cosecha),
                s.estado_cultivo_mostrado || '', s.ha_perdidas === null ? '' : Number(s.ha_perdidas), s.ha_a_cosechar === null ? '' : s.ha_a_cosechar, f(s.fecha_cosecha),
                s.ha_cosechadas === null ? '' : Number(s.ha_cosechadas), s.semilla_kg === null ? '' : Number(s.semilla_kg), s.semilla_lote || '',
                s.densidad || (s.densidad_sem_m ? s.densidad_sem_m + ' sem/m' : ''), s.sembradora || '',
                s.sin_liberar ? 'No — ' + (s.sin_liberacion_motivo || 'sin motivo') : 'Sí', [s.observaciones, s.incidentes].filter(Boolean).join(' · ')]);
        }
        const resumen = [['RESUMEN DE SIEMBRA — ' + camp.codigo], [], ['Variedad', 'Cultivo', 'Lotes', 'Ha planificadas', 'Ha habilitadas', 'Ha sembradas', 'Avance %', 'Ha perdidas', 'Ha cosechadas']];
        for (const g of r.por_variedad) resumen.push([g.variedad, g.cultivo, g.lotes, g.ha_plan, g.ha_habilitada, g.ha_sembrada, g.avance_pct === null ? '' : g.avance_pct, g.ha_perdida, g.ha_cosechada]);
        resumen.push(['TOTAL', '', r.totales.lotes, r.totales.ha_plan, r.totales.ha_habilitada, r.totales.ha_sembrada, r.totales.avance_pct === null ? '' : r.totales.avance_pct, r.totales.ha_perdida, r.totales.ha_cosechada]);
        const wb = XLSX.utils.book_new();
        const ws1 = XLSX.utils.aoa_to_sheet(resumen); ws1['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 7 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 13 }];
        const ws2 = XLSX.utils.aoa_to_sheet(hoja); ws2['!cols'] = hoja[4].map((t, i) => ({ wch: [2, 6, 12, 23].includes(i) ? 22 : 13 }));
        XLSX.utils.book_append_sheet(wb, ws1, 'Resumen');
        XLSX.utils.book_append_sheet(wb, ws2, 'Control Siembra');
        return { buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), nombre: `Control_Siembra_${camp.codigo.replace(/[^A-Za-z0-9-]/g, '_')}.xlsx` };
    }
}

SiembraService.ErrorProduccion = ErrorProduccion;
module.exports = SiembraService;

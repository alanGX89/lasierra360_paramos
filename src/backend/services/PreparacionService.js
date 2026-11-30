/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PREPARACIÓN DEL ÁREA — Procedimiento RV.PPRO.02 · Formulario RV.FPRO.02.1
 * ═══════════════════════════════════════════════════════════════════════════════
 * Una orden de preparación por lote y campaña, en los 4 bloques del Control Integral:
 *   1. Contexto        área, cultivo a establecer, clima, cultivo anterior (sale del historial)
 *   2. Inspección      accesos, drenajes, erosión, compactación, malezas; riesgos con su
 *                      medida y oportunidades con cómo medir su eficacia (por separado);
 *                      análisis de suelo si la gerencia lo dispone
 *   3. Ejecución       labores con la revisión de la máquina (§4.8: con fallas no entra),
 *                      enmiendas que salen de bodega, desvíos registrados en el momento
 *   4. Liberación      nivelación, drenajes, humedad, sin obstáculos, condiciones; sin
 *                      desvíos ni riesgos abiertos (§4.9); firma del coordinador
 * Tablas de la migración 038.
 */
'use strict';

const db = require('../config/database');
const { ErrorProduccion, texto, numero, entero, fechaValida, hoyBolivia, si, n2 } = require('./ProduccionComun');

const LABORES = ['Limpieza y desbroce', 'Retiro de residuos', 'Limpieza de canales', 'Subsolado', 'Arado', 'Rastra', 'Nivelación', 'Camellones / camas', 'Apertura de surcos', 'Drenajes', 'Otra'];
const ENMIENDAS = ['Cal agrícola', 'Yeso agrícola', 'Materia orgánica', 'Compost', 'Otra enmienda autorizada'];
const DESVIOS = ['Derrame', 'Error de dosis', 'Falla de maquinaria', 'Lluvia / clima', 'Accidente o incidente', 'Cambio de plan', 'Otro'];
const CHECKLIST = [['mecanico', 'Estado mecánico'], ['hidraulico', 'Sistemas hidráulicos'], ['neumaticos', 'Neumáticos'], ['frenos', 'Frenos'],
    ['luces', 'Luces'], ['fugas', 'Sin fugas de aceite'], ['seguridad', 'Dispositivos de seguridad']];
const INSPECCION = ['accesos', 'drenajes', 'erosion', 'compactacion', 'malezas'];
const CALIFICACION = ['bien', 'atencion', 'mal'];
const LIBERACION = [['lib_nivelacion', 'Nivelación'], ['lib_drenajes', 'Drenajes'], ['lib_humedad', 'Humedad adecuada'], ['lib_obstaculos', 'Sin obstáculos'], ['lib_condiciones', 'Condiciones para la siembra']];

const COLUMNAS = `
    p.*, p.fecha_inicio::text AS fecha_inicio, p.fecha_fin::text AS fecha_fin, p.insp_fecha::text AS insp_fecha, p.suelo_fecha::text AS suelo_fecha,
    lm.nombre AS lote, lm.area_ha AS lote_area_ha, g.nombre AS bloque, c.codigo AS campania, c.nombre AS campania_nombre`;
const DESDE = `FROM preparaciones p JOIN lotes_mapa lm ON lm.id = p.lote_id LEFT JOIN grupos_lotes g ON g.id = lm.grupo_id JOIN campanias c ON c.id = p.campania_id`;

class PreparacionService {
    static get catalogos() {
        return { labores: LABORES, enmiendas: ENMIENDAS, desvios: DESVIOS, checklist: CHECKLIST, inspeccion: INSPECCION, calificacion: CALIFICACION, liberacion: LIBERACION };
    }

    // ── Consultas ────────────────────────────────────────────────────────────
    static async listar({ campania_id, estado } = {}) {
        const cond = [], val = [];
        if (campania_id) { val.push(campania_id); cond.push(`p.campania_id = $${val.length}`); }
        if (estado) { val.push(estado); cond.push(`p.estado = $${val.length}`); }
        return (await db.query(`
            SELECT ${COLUMNAS}, NULL AS lib_firma,
                   (SELECT count(*)::int FROM preparacion_labores l WHERE l.preparacion_id = p.id AND NOT l.anulada) AS labores,
                   (SELECT coalesce(sum(l.ha), 0) FROM preparacion_labores l WHERE l.preparacion_id = p.id AND NOT l.anulada) AS ha_trabajadas,
                   (SELECT coalesce(sum(l.horas), 0) FROM preparacion_labores l WHERE l.preparacion_id = p.id AND NOT l.anulada) AS horas,
                   (SELECT coalesce(sum(l.diesel_l), 0) FROM preparacion_labores l WHERE l.preparacion_id = p.id AND NOT l.anulada) AS diesel_l,
                   (SELECT coalesce(sum(l.costo_bs), 0) FROM preparacion_labores l WHERE l.preparacion_id = p.id AND NOT l.anulada) AS costo_bs,
                   (SELECT string_agg(DISTINCT l.labor, ', ') FROM preparacion_labores l WHERE l.preparacion_id = p.id AND NOT l.anulada) AS labores_hechas,
                   (SELECT count(*)::int FROM preparacion_enmiendas e WHERE e.preparacion_id = p.id AND NOT e.anulada) AS enmiendas,
                   (SELECT count(*)::int FROM preparacion_desvios d WHERE d.preparacion_id = p.id AND d.estado = 'abierto') AS desvios_abiertos,
                   (SELECT count(*)::int FROM preparacion_riesgos r WHERE r.preparacion_id = p.id AND r.tipo = 'riesgo' AND r.estado = 'abierto') AS riesgos_abiertos,
                   (SELECT string_agg(r.descripcion, ' · ') FROM preparacion_riesgos r WHERE r.preparacion_id = p.id AND r.tipo = 'oportunidad') AS oportunidades,
                   (SELECT count(*)::int FROM siembras s WHERE s.campania_id = p.campania_id AND s.lote_id = p.lote_id) AS siembras
              ${DESDE} ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''}
             ORDER BY (p.estado = 'anulada'), g.nombre NULLS LAST, lm.nombre`, val)).rows;
    }

    static async detalle(id) {
        const p = (await db.query(`SELECT ${COLUMNAS} ${DESDE} WHERE p.id = $1`, [id])).rows[0];
        if (!p) throw new ErrorProduccion(404, 'Orden de preparación no encontrada');
        const q = (sql) => db.query(sql, [id]).then(r => r.rows);
        const [riesgos, labores, enmiendas, desvios] = await Promise.all([
            q(`SELECT * FROM preparacion_riesgos WHERE preparacion_id = $1 ORDER BY tipo DESC, id`),
            q(`SELECT l.*, l.fecha::text AS fecha, t.identificador AS tractor FROM preparacion_labores l LEFT JOIN tractores t ON t.id = l.tractor_id WHERE l.preparacion_id = $1 ORDER BY l.fecha, l.id`),
            q(`SELECT e.*, e.fecha::text AS fecha FROM preparacion_enmiendas e WHERE e.preparacion_id = $1 ORDER BY e.fecha, e.id`),
            q(`SELECT d.*, d.fecha::text AS fecha FROM preparacion_desvios d WHERE d.preparacion_id = $1 ORDER BY (d.estado = 'cerrado'), d.fecha DESC, d.id DESC`)
        ]);
        const historial = await this.historial(p.lote_id, p.campania_id);
        return { ...p, riesgos, labores, enmiendas, desvios, historial, requisitos: this._requisitosLiberacion(p, riesgos, desvios) };
    }

    /** Revisión del historial del lote (§4.3): siembras, aplicaciones y preparaciones anteriores */
    static async historial(loteId, campaniaActual) {
        const lote = (await db.query('SELECT nombre FROM lotes_mapa WHERE id = $1', [loteId])).rows[0];
        if (!lote) throw new ErrorProduccion(404, 'Lote no encontrado');
        const siembras = (await db.query(
            `SELECT c.codigo AS campania, s.cultivo, s.variedad, s.area_ha, s.fecha_siembra::text AS fecha_siembra, s.estado, s.rendimiento_tn, s.ha_cosechadas
               FROM siembras s JOIN campanias c ON c.id = s.campania_id
              WHERE s.lote_id = $1 AND ($2::int IS NULL OR s.campania_id <> $2)
              ORDER BY c.fecha_inicio DESC NULLS LAST, s.id DESC LIMIT 10`, [loteId, campaniaActual || null])).rows;
        // Las OA guardan el lote como texto ("C1-C2-C3"), con o sin el id del lote
        const aplicaciones = (await db.query(
            `SELECT o.numero_orden, o.fecha_ejecucion::text AS fecha, o.cultivo, o.campania, o.estado,
                    (SELECT string_agg(op.nombre_producto, ', ') FROM orden_productos op WHERE op.orden_id = o.id) AS productos
               FROM ordenes o
              WHERE EXISTS (SELECT 1 FROM orden_lotes ol WHERE ol.orden_id = o.id
                             AND (ol.lote_id = $1 OR ol.lote_mapa_id = $1
                                  OR upper($2) = ANY (string_to_array(upper(replace(coalesce(ol.lote, ''), ' ', '')), '-'))))
              ORDER BY o.id DESC LIMIT 15`, [loteId, lote.nombre.replace(/\s+/g, '')]).catch(() => ({ rows: [] }))).rows;
        const preparaciones = (await db.query(
            `SELECT c.codigo AS campania, p.estado, p.sistema_preparacion, p.liberado_en,
                    (SELECT string_agg(DISTINCT l.labor, ', ') FROM preparacion_labores l WHERE l.preparacion_id = p.id AND NOT l.anulada) AS labores
               FROM preparaciones p JOIN campanias c ON c.id = p.campania_id
              WHERE p.lote_id = $1 AND ($2::int IS NULL OR p.campania_id <> $2) ORDER BY p.id DESC LIMIT 5`, [loteId, campaniaActual || null])).rows;
        const ultima = siembras[0];
        return {
            cultivo_anterior: ultima ? `${ultima.cultivo}${ultima.variedad ? ' ' + ultima.variedad : ''} (${ultima.campania})` : null,
            siembras, aplicaciones, preparaciones
        };
    }

    /** Qué falta para liberar (se muestra en pantalla y se exige al liberar) */
    static _requisitosLiberacion(p, riesgos, desvios) {
        const falta = [];
        if (!p.insp_fecha) falta.push('Registrar la inspección inicial');
        const desAbiertos = desvios.filter(d => d.estado === 'abierto').length;
        if (desAbiertos) falta.push(`Cerrar ${desAbiertos} desvío(s) abierto(s)`);
        const riesAbiertos = riesgos.filter(r => r.tipo === 'riesgo' && r.estado === 'abierto').length;
        if (riesAbiertos) falta.push(`Evaluar y cerrar ${riesAbiertos} riesgo(s): confirmar que la medida se aplicó`);
        return falta;
    }

    // ── Programar (una o varias órdenes a la vez) ────────────────────────────
    static async programar(b, usuario) {
        const campaniaId = entero(b.campania_id);
        const lotes = (Array.isArray(b.lote_ids) ? b.lote_ids : [b.lote_id]).map(entero).filter(Boolean);
        if (!campaniaId) throw new ErrorProduccion(400, 'Elija la campaña');
        if (!lotes.length) throw new ErrorProduccion(400, 'Elija al menos un lote');
        const comunes = {
            cultivo_establecer: texto(b.cultivo_establecer, 50), sistema_preparacion: texto(b.sistema_preparacion, 80),
            fecha_inicio: fechaValida(b.fecha_inicio), fecha_fin: fechaValida(b.fecha_fin), observaciones: texto(b.observaciones, 2000)
        };
        if (comunes.fecha_inicio && comunes.fecha_fin && comunes.fecha_fin < comunes.fecha_inicio) throw new ErrorProduccion(400, 'La fecha de fin no puede ser antes que la de inicio');
        const client = await db.getClient();
        const creadas = [], yaTenian = [];
        try {
            await client.query('BEGIN');
            let numero = Number((await client.query('SELECT coalesce(max(numero), 0) AS n FROM preparaciones WHERE campania_id = $1', [campaniaId])).rows[0].n);
            for (const loteId of lotes) {
                const lote = (await client.query('SELECT id, nombre, area_ha FROM lotes_mapa WHERE id = $1 AND activo', [loteId])).rows[0];
                if (!lote) throw new ErrorProduccion(400, 'Uno de los lotes no existe o está dado de baja');
                const existe = (await client.query(`SELECT id FROM preparaciones WHERE campania_id = $1 AND lote_id = $2 AND estado <> 'anulada'`, [campaniaId, loteId])).rows[0];
                if (existe) { yaTenian.push(lote.nombre); continue; }
                const hist = await this.historial(loteId, campaniaId);
                numero += 1;
                const r = await client.query(
                    `INSERT INTO preparaciones (numero, campania_id, lote_id, area_ha, cultivo_establecer, sistema_preparacion, fecha_inicio, fecha_fin,
                                                cultivo_anterior, observaciones, creado_por, creado_por_nombre)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
                    [numero, campaniaId, loteId, lote.area_ha, comunes.cultivo_establecer, comunes.sistema_preparacion, comunes.fecha_inicio, comunes.fecha_fin,
                     hist.cultivo_anterior, comunes.observaciones, usuario.id || null, usuario.nombre]);
                creadas.push({ id: r.rows[0].id, lote: lote.nombre });
            }
            await client.query('COMMIT');
        } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
        return { creadas, ya_tenian: yaTenian };
    }

    static async _abierta(id, client = db) {
        const p = (await client.query('SELECT * FROM preparaciones WHERE id = $1', [id])).rows[0];
        if (!p) throw new ErrorProduccion(404, 'Orden de preparación no encontrada');
        if (p.estado === 'liberada') throw new ErrorProduccion(400, 'El lote ya fue liberado; la orden está cerrada');
        if (p.estado === 'anulada') throw new ErrorProduccion(400, 'La orden está anulada');
        return p;
    }

    /** Bloques 1 y 2: contexto, inspección inicial y análisis de suelo */
    static async editar(id, cambios, quien) {
        await this._abierta(id);
        // Lo que no se envía queda como estaba
        const actual = (await db.query(`SELECT *, fecha_inicio::text AS fecha_inicio, fecha_fin::text AS fecha_fin, insp_fecha::text AS insp_fecha,
                                               suelo_fecha::text AS suelo_fecha FROM preparaciones WHERE id = $1`, [id])).rows[0];
        const b = { ...actual };
        for (const [k, v] of Object.entries(cambios || {})) if (v !== undefined) b[k] = v;
        const cal = (v) => (CALIFICACION.includes(v) ? v : null);
        const d = {
            area_ha: numero(b.area_ha), cultivo_establecer: texto(b.cultivo_establecer, 50), sistema_preparacion: texto(b.sistema_preparacion, 80),
            fecha_inicio: fechaValida(b.fecha_inicio), fecha_fin: fechaValida(b.fecha_fin), clima: texto(b.clima, 200),
            cultivo_anterior: texto(b.cultivo_anterior, 100), observaciones: texto(b.observaciones, 2000),
            insp_fecha: fechaValida(b.insp_fecha), insp_accesos: cal(b.insp_accesos), insp_drenajes: cal(b.insp_drenajes), insp_erosion: cal(b.insp_erosion),
            insp_compactacion: cal(b.insp_compactacion), insp_malezas: cal(b.insp_malezas), insp_observaciones: texto(b.insp_observaciones, 2000),
            suelo_requerido: si(b.suelo_requerido), suelo_fecha: fechaValida(b.suelo_fecha), suelo_laboratorio: texto(b.suelo_laboratorio, 150),
            suelo_ph: numero(b.suelo_ph), suelo_textura: texto(b.suelo_textura, 80), suelo_mo: numero(b.suelo_mo), suelo_salinidad: texto(b.suelo_salinidad, 80),
            suelo_nutrientes: texto(b.suelo_nutrientes, 2000), suelo_enmiendas: texto(b.suelo_enmiendas, 2000)
        };
        if (d.area_ha !== null && d.area_ha <= 0) throw new ErrorProduccion(400, 'El área debe ser mayor a 0');
        if (d.fecha_inicio && d.fecha_fin && d.fecha_fin < d.fecha_inicio) throw new ErrorProduccion(400, 'La fecha de fin no puede ser antes que la de inicio');
        if (d.suelo_ph !== null && (d.suelo_ph < 0 || d.suelo_ph > 14)) throw new ErrorProduccion(400, 'El pH debe estar entre 0 y 14');
        const inspeccionCompleta = INSPECCION.every(k => d['insp_' + k]);
        if (d.insp_fecha && !inspeccionCompleta) throw new ErrorProduccion(400, 'Para registrar la inspección califique accesos, drenajes, erosión, compactación y malezas');
        if (!d.insp_fecha && inspeccionCompleta) d.insp_fecha = hoyBolivia();
        const cols = Object.keys(d);
        await db.query(`UPDATE preparaciones SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')},
                               insp_por = CASE WHEN $${cols.length + 1}::date IS NOT NULL THEN coalesce(insp_por, $${cols.length + 2}) ELSE insp_por END, updated_at = NOW()
                         WHERE id = $${cols.length + 3}`, [...cols.map(c => d[c]), d.insp_fecha, quien, id]);
        return this.detalle(id);
    }

    // ── Riesgos y oportunidades (secciones separadas) ────────────────────────
    static async agregarRiesgo(id, b, quien) {
        await this._abierta(id);
        const tipo = b.tipo === 'oportunidad' ? 'oportunidad' : 'riesgo';
        const descripcion = texto(b.descripcion, 500), accion = texto(b.accion, 500);
        if (!descripcion) throw new ErrorProduccion(400, tipo === 'riesgo' ? 'Describa el riesgo' : 'Describa la oportunidad');
        if (!accion) throw new ErrorProduccion(400, tipo === 'riesgo' ? 'Indique la medida para controlar el riesgo' : 'Indique cómo se va a evaluar su eficacia');
        await db.query('INSERT INTO preparacion_riesgos (preparacion_id, tipo, descripcion, accion, registrado_por) VALUES ($1,$2,$3,$4,$5)', [id, tipo, descripcion, accion, quien]);
        return this.detalle(id);
    }

    static async cerrarRiesgo(riesgoId, b, quien) {
        const r = (await db.query('SELECT * FROM preparacion_riesgos WHERE id = $1', [riesgoId])).rows[0];
        if (!r) throw new ErrorProduccion(404, 'Registro no encontrado');
        await this._abierta(r.preparacion_id);
        const resultado = texto(b.resultado, 500);
        if (!resultado) throw new ErrorProduccion(400, r.tipo === 'riesgo' ? 'Indique cómo quedó mitigado el riesgo' : 'Indique el resultado de la evaluación');
        await db.query(`UPDATE preparacion_riesgos SET estado = 'cerrado', resultado = $1, cerrado_por = $2, cerrado_en = NOW() WHERE id = $3`, [resultado, quien, riesgoId]);
        return this.detalle(r.preparacion_id);
    }

    // ── Labores (con la revisión de la máquina) ──────────────────────────────
    static async registrarLabor(id, b, quien) {
        const p = await this._abierta(id);
        const labor = texto(b.labor, 60);
        if (!labor) throw new ErrorProduccion(400, 'Elija la labor');
        const fecha = fechaValida(b.fecha) || hoyBolivia();
        if (fecha > hoyBolivia()) throw new ErrorProduccion(400, 'La fecha no puede ser futura');
        const tractorId = entero(b.tractor_id);
        const maquina = texto(b.maquina, 150);
        const esMecanica = !/^(Limpieza|Retiro)/.test(labor);
        if (esMecanica && !tractorId && !maquina) throw new ErrorProduccion(400, 'Indique la máquina que hizo la labor');
        // §4.8: los equipos con fallas no pueden ingresar al campo
        const lista = b.checklist && typeof b.checklist === 'object' ? b.checklist : {};
        const checklist = Object.fromEntries(CHECKLIST.map(([k]) => [k, si(lista[k])]));
        if (esMecanica) {
            const fallan = CHECKLIST.filter(([k]) => !checklist[k]).map(([, n]) => n);
            if (fallan.length) throw new ErrorProduccion(400, `La máquina no puede ingresar al campo hasta repararse (RV.PPRO.02 §4.8). Falla: ${fallan.join(', ')}.`);
        }
        const d = { ha: numero(b.ha), horas: numero(b.horas), diesel_l: numero(b.diesel_l), costo_bs: numero(b.costo_bs) };
        for (const [k, v] of Object.entries(d)) if (v !== null && v < 0) throw new ErrorProduccion(400, `El valor de ${k.replace('_', ' ')} no puede ser negativo`);
        const area = Number(p.area_ha || 0);
        if (d.ha !== null && area && d.ha > area * 1.05) throw new ErrorProduccion(400, `${d.ha} ha es más que el área del lote (${area} ha). Si fue más de una pasada, regístrelas por separado.`);
        await db.query(
            `INSERT INTO preparacion_labores (preparacion_id, fecha, labor, tractor_id, maquina, implemento, operador, ha, horas, diesel_l, costo_bs, checklist, observaciones, registrado_por)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
            [id, fecha, labor, tractorId, maquina, texto(b.implemento, 150), texto(b.operador, 150), d.ha, d.horas, d.diesel_l, d.costo_bs,
             JSON.stringify(esMecanica ? checklist : {}), texto(b.observaciones, 500), quien]);
        await db.query(`UPDATE preparaciones SET estado = 'en_labores', fecha_inicio = coalesce(fecha_inicio, $1), updated_at = NOW() WHERE id = $2`, [fecha, id]);
        return this.detalle(id);
    }

    static async registrarEnmienda(id, b, quien) {
        await this._abierta(id);
        const enmienda = texto(b.enmienda, 60);
        if (!enmienda) throw new ErrorProduccion(400, 'Elija la enmienda');
        const cantidad = numero(b.cantidad);
        if (!cantidad || cantidad <= 0) throw new ErrorProduccion(400, 'Indique la cantidad aplicada');
        const fecha = fechaValida(b.fecha) || hoyBolivia();
        const productoId = entero(b.producto_id);
        let producto = texto(b.producto, 150), unidad = texto(b.unidad, 20);
        if (productoId) {
            const pr = (await db.query('SELECT nombre, unidad::text AS unidad FROM productos WHERE id = $1', [productoId])).rows[0];
            if (!pr) throw new ErrorProduccion(400, 'El producto elegido no existe');
            producto = producto || pr.nombre; unidad = unidad || pr.unidad;
        }
        await db.query(
            `INSERT INTO preparacion_enmiendas (preparacion_id, fecha, enmienda, producto_id, producto, cantidad, unidad, ha, nota_salida, observaciones, registrado_por)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [id, fecha, enmienda, productoId, producto, cantidad, unidad || 'kg', numero(b.ha), texto(b.nota_salida, 60), texto(b.observaciones, 500), quien]);
        await db.query(`UPDATE preparaciones SET estado = 'en_labores', updated_at = NOW() WHERE id = $1`, [id]);
        return this.detalle(id);
    }

    /** Labor o enmienda cargada por error: se anula con motivo (no se borra) */
    static async anularRegistro(tabla, registroId, motivo) {
        const t = { labor: 'preparacion_labores', enmienda: 'preparacion_enmiendas' }[tabla];
        if (!t) throw new ErrorProduccion(400, 'Registro desconocido');
        const m = texto(motivo, 300);
        if (!m) throw new ErrorProduccion(400, 'Escriba el motivo de la anulación');
        const r = (await db.query(`SELECT preparacion_id, anulada FROM ${t} WHERE id = $1`, [registroId])).rows[0];
        if (!r) throw new ErrorProduccion(404, 'Registro no encontrado');
        if (r.anulada) throw new ErrorProduccion(400, 'Ya estaba anulado');
        await this._abierta(r.preparacion_id);
        await db.query(`UPDATE ${t} SET anulada = TRUE, anulada_motivo = $1 WHERE id = $2`, [m, registroId]);
        return this.detalle(r.preparacion_id);
    }

    // ── Desvíos (en tiempo real, abiertos hasta resolverse) ──────────────────
    static async registrarDesvio(id, b, quien) {
        await this._abierta(id);
        const tipo = texto(b.tipo, 40), descripcion = texto(b.descripcion, 600);
        if (!tipo) throw new ErrorProduccion(400, 'Elija el tipo de desvío');
        if (!descripcion) throw new ErrorProduccion(400, 'Describa qué pasó');
        await db.query(
            `INSERT INTO preparacion_desvios (preparacion_id, fecha, tipo, descripcion, impacto, accion, registrado_por) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [id, fechaValida(b.fecha) || hoyBolivia(), tipo, descripcion, texto(b.impacto, 500), texto(b.accion, 500), quien]);
        return this.detalle(id);
    }

    static async cerrarDesvio(desvioId, b, quien) {
        const d = (await db.query('SELECT * FROM preparacion_desvios WHERE id = $1', [desvioId])).rows[0];
        if (!d) throw new ErrorProduccion(404, 'Desvío no encontrado');
        if (d.estado === 'cerrado') throw new ErrorProduccion(400, 'El desvío ya estaba cerrado');
        await this._abierta(d.preparacion_id);
        const cierre = texto(b.cierre, 500);
        if (!cierre) throw new ErrorProduccion(400, 'Indique cómo se resolvió');
        await db.query(`UPDATE preparacion_desvios SET estado = 'cerrado', cierre = $1, cerrado_por = $2, cerrado_en = NOW() WHERE id = $3`, [cierre, quien, desvioId]);
        return this.detalle(d.preparacion_id);
    }

    // ── Bloque 4: inspección final y liberación ──────────────────────────────
    static async liberar(id, b, quien) {
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            const p = (await client.query('SELECT * FROM preparaciones WHERE id = $1 FOR UPDATE', [id])).rows[0];
            if (!p) throw new ErrorProduccion(404, 'Orden de preparación no encontrada');
            if (p.estado !== 'programada' && p.estado !== 'en_labores') throw new ErrorProduccion(400, p.estado === 'liberada' ? 'El lote ya fue liberado' : 'La orden está anulada');
            const riesgos = (await client.query('SELECT tipo, estado FROM preparacion_riesgos WHERE preparacion_id = $1', [id])).rows;
            const desvios = (await client.query('SELECT estado FROM preparacion_desvios WHERE preparacion_id = $1', [id])).rows;
            const falta = this._requisitosLiberacion(p, riesgos, desvios);
            if (falta.length) throw new ErrorProduccion(400, 'Antes de liberar: ' + falta.join('; ') + '.');
            const no = LIBERACION.filter(([k]) => !si(b[k])).map(([, n]) => n);
            if (no.length) throw new ErrorProduccion(400, `No se puede liberar: falta verificar ${no.join(', ')}.`);
            const area = numero(b.lib_area_habilitada);
            if (!area || area <= 0) throw new ErrorProduccion(400, 'Indique el área habilitada para sembrar');
            if (p.area_ha && area > Number(p.area_ha) * 1.05) throw new ErrorProduccion(400, `El área habilitada (${area} ha) es mayor que la del lote (${Number(p.area_ha)} ha)`);
            const firma = typeof b.lib_firma === 'string' && b.lib_firma.startsWith('data:image/') && b.lib_firma.length < 400000 ? b.lib_firma : null;
            if (!firma) throw new ErrorProduccion(400, 'Falta la firma del responsable');
            await client.query(
                `UPDATE preparaciones SET estado = 'liberada', lib_nivelacion = TRUE, lib_drenajes = TRUE, lib_humedad = TRUE, lib_obstaculos = TRUE, lib_condiciones = TRUE,
                        lib_area_habilitada = $1, lib_observaciones = $2, lib_firma = $3, liberado_por = $4, liberado_en = NOW(),
                        fecha_fin = coalesce(fecha_fin, $5), updated_at = NOW()
                  WHERE id = $6`, [area, texto(b.lib_observaciones, 2000), firma, quien, hoyBolivia(), id]);
            // Las siembras del lote en la campaña quedan ligadas a esta preparación
            await client.query(`UPDATE siembras SET preparacion_id = $1, area_habilitada = coalesce(area_habilitada, $2) WHERE campania_id = $3 AND lote_id = $4`,
                [id, area, p.campania_id, p.lote_id]);
            await client.query('COMMIT');
        } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
        return this.detalle(id);
    }

    static async anular(id, motivo) {
        const p = (await db.query('SELECT * FROM preparaciones WHERE id = $1', [id])).rows[0];
        if (!p) throw new ErrorProduccion(404, 'Orden de preparación no encontrada');
        if (p.estado === 'anulada') throw new ErrorProduccion(400, 'Ya estaba anulada');
        const m = texto(motivo, 1000);
        if (!m) throw new ErrorProduccion(400, 'Escriba el motivo de la anulación');
        if (p.estado === 'liberada') {
            const s = (await db.query('SELECT count(*)::int AS n FROM siembras WHERE preparacion_id = $1', [id])).rows[0].n;
            if (s) throw new ErrorProduccion(400, 'El lote ya tiene siembras registradas con esta liberación; no se puede anular');
        }
        await db.query(`UPDATE preparaciones SET estado = 'anulada', anulada_motivo = $1, updated_at = NOW() WHERE id = $2`, [m, id]);
        return this.detalle(id);
    }

    /** Totales de la campaña para el encabezado de la pantalla */
    static resumir(lista) {
        const vivas = lista.filter(p => p.estado !== 'anulada');
        const s = (k) => n2(vivas.reduce((t, p) => t + Number(p[k] || 0), 0));
        return {
            ordenes: vivas.length, programadas: vivas.filter(p => p.estado === 'programada').length,
            en_labores: vivas.filter(p => p.estado === 'en_labores').length, liberadas: vivas.filter(p => p.estado === 'liberada').length,
            ha_lotes: s('area_ha'), ha_liberadas: n2(vivas.filter(p => p.estado === 'liberada').reduce((t, p) => t + Number(p.lib_area_habilitada || p.area_ha || 0), 0)),
            ha_trabajadas: s('ha_trabajadas'), horas: s('horas'), diesel_l: s('diesel_l'), costo_bs: s('costo_bs'),
            desvios_abiertos: vivas.reduce((t, p) => t + p.desvios_abiertos, 0)
        };
    }
}

PreparacionService.ErrorProduccion = ErrorProduccion;
module.exports = PreparacionService;

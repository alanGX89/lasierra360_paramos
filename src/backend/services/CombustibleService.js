/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * COMBUSTIBLE (DIÉSEL Y GASOLINA) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Reemplaza el Excel "Balance de combustible y lubricantes" (RV.FADM.01.2):
 *
 *   ingreso  → entra al tanque (compra con hoja de ruta, o combustible que vuelve)
 *   egreso   → sale con un VALE numerado a una máquina o vehículo
 *   ajuste   → diferencia con la medición del tanque (+ o −)
 *   saldo    = ingresos − egresos ± ajustes   (calculado, nunca escrito a mano)
 *
 * Reglas: un número de vale no se repite; no se entrega más de lo que hay en el
 * tanque; nada se borra (se anula con motivo y queda registrado).
 * Tablas de la migración 035.
 */
'use strict';

const XLSX = require('xlsx');
const db = require('../config/database');

const COMBUSTIBLES = { diesel: 'Diésel', gasolina: 'Gasolina' };
// Por debajo de esto se avisa que hay que comprar (litros)
const STOCK_MINIMO = { diesel: 1000, gasolina: 50 };
const TIPOS_EQUIPO = ['tractor', 'fumigadora', 'cosechadora', 'skidder', 'camioneta', 'camion', 'moto', 'motobomba', 'generador', 'otro'];

class ErrorCombustible extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const n2 = (v) => Math.round(Number(v || 0) * 100) / 100;
const texto = (v, max = 200) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);
const numero = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));
const fechaValida = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(String(v).slice(0, 10)) ? String(v).slice(0, 10) : null);
const hoyBolivia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
/** "2026-10" → primer y último día del mes */
function rangoMes(mes) {
    const m = /^(\d{4})-(\d{2})$/.exec(mes || '') || /^(\d{4})-(\d{2})/.exec(hoyBolivia());
    const anio = Number(m[1]), num = Number(m[2]);
    const dias = new Date(Date.UTC(anio, num, 0)).getUTCDate();
    return { mes: `${m[1]}-${m[2]}`, desde: `${m[1]}-${m[2]}-01`, hasta: `${m[1]}-${m[2]}-${String(dias).padStart(2, '0')}`, dias };
}

// Litros con su signo: lo que suma o resta al tanque
const SIGNO = `CASE m.tipo WHEN 'egreso' THEN -m.litros ELSE m.litros END`;

class CombustibleService {
    static get COMBUSTIBLES() { return COMBUSTIBLES; }
    static get TIPOS_EQUIPO() { return TIPOS_EQUIPO; }

    /** Saldo del tanque (opcionalmente hasta una fecha, inclusive) */
    static async saldo(combustible, hasta = null, conexion = db) {
        const { rows } = await conexion.query(
            `SELECT COALESCE(SUM(${SIGNO}), 0) AS s FROM combustible_movimientos m
              WHERE m.combustible = $1 AND NOT m.anulado AND ($2::date IS NULL OR m.fecha <= $2::date)`,
            [combustible, hasta]);
        return n2(rows[0].s);
    }

    /**
     * El que sigue al último vale registrado o anulado en el talonario (no al mayor:
     * al cambiar de talonario la numeración vuelve a empezar)
     */
    static async siguienteVale(combustible, conexion = db) {
        const { rows } = await conexion.query(
            `SELECT n FROM (
                SELECT numero_vale AS n, fecha, created_at FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'egreso' AND NOT anulado
                UNION ALL
                SELECT numero_vale, fecha, created_at FROM combustible_vales_anulados WHERE combustible = $1 AND NOT quitado
             ) v ORDER BY fecha DESC, created_at DESC LIMIT 1`,
            [combustible]);
        let n = rows[0] ? Number(rows[0].n) + 1 : 1;
        // Si ese número ya se usó o se anuló (vales cargados fuera de orden), el siguiente libre
        const usados = new Set((await conexion.query(
            `SELECT numero_vale FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'egreso' AND NOT anulado AND numero_vale >= $2
             UNION SELECT numero_vale FROM combustible_vales_anulados WHERE combustible = $1 AND NOT quitado AND numero_vale >= $2`,
            [combustible, n])).rows.map(r => Number(r.numero_vale)));
        while (usados.has(n)) n++;
        return n;
    }

    /** Vales anulados en el talonario dentro de un periodo */
    static async valesAnulados(desde, hasta, combustibles = Object.keys(COMBUSTIBLES)) {
        return (await db.query(
            `SELECT id, combustible, numero_vale, to_char(fecha, 'YYYY-MM-DD') AS fecha, motivo, registrado_por, origen
               FROM combustible_vales_anulados
              WHERE NOT quitado AND combustible = ANY($3) AND fecha BETWEEN $1 AND $2
              ORDER BY combustible, numero_vale`, [desde, hasta, combustibles])).rows;
    }

    /** Todo lo de la pantalla para un mes: saldos, movimientos, consumo por equipo y avisos */
    static async resumen(mesTexto) {
        const r = rangoMes(mesTexto);
        const movs = (await db.query(
            `SELECT m.*, to_char(m.fecha, 'YYYY-MM-DD') AS fecha, e.nombre AS equipo_nombre, e.tipo AS equipo_tipo,
                    e.medidor AS equipo_medidor, e.placa AS equipo_placa
               FROM combustible_movimientos m LEFT JOIN combustible_equipos e ON e.id = m.equipo_id
              WHERE m.fecha BETWEEN $1 AND $2
              ORDER BY m.fecha, m.tipo DESC, m.numero_vale NULLS FIRST, m.id`, [r.desde, r.hasta])).rows
            .map(m => ({ ...m, litros: n2(m.litros), precio_litro: m.precio_litro == null ? null : Number(m.precio_litro), lectura: m.lectura == null ? null : Number(m.lectura) }));

        const anulados = await this.valesAnulados(r.desde, r.hasta);
        const tanques = {};
        for (const c of Object.keys(COMBUSTIBLES)) {
            const delMes = movs.filter(m => m.combustible === c && !m.anulado);
            const suma = (tipo) => n2(delMes.filter(m => m.tipo === tipo).reduce((s, m) => s + m.litros, 0));
            const saldoInicial = await this.saldo(c, new Date(Date.parse(r.desde) - 86400000).toISOString().slice(0, 10));
            const valesAnulados = anulados.filter(a => a.combustible === c);
            // Los anulados en el talonario cuentan en la numeración: no son vales que faltan
            const vales = [...delMes.filter(m => m.tipo === 'egreso').map(m => m.numero_vale), ...valesAnulados.map(a => a.numero_vale)].sort((a, b) => a - b);
            tanques[c] = {
                nombre: COMBUSTIBLES[c],
                saldo: await this.saldo(c),
                saldo_inicial_mes: saldoInicial,
                ingresos_mes: suma('ingreso'),
                egresos_mes: suma('egreso'),
                ajustes_mes: suma('ajuste'),
                saldo_fin_mes: await this.saldo(c, r.hasta),
                minimo: STOCK_MINIMO[c],
                siguiente_vale: await this.siguienteVale(c),
                vales_faltantes: this._huecos(vales),
                vales_anulados: valesAnulados
            };
        }

        return {
            mes: r.mes, desde: r.desde, hasta: r.hasta,
            tanques,
            movimientos: movs,
            por_equipo: this._porEquipo(movs),
            equipos: (await db.query(`SELECT * FROM combustible_equipos ORDER BY activo DESC, combustible, nombre`)).rows,
            historial_equipos: await this._historialEquipos(),
            sugerencias: {
                entregado_a: (await db.query(`SELECT entregado_a AS v, count(*) FROM combustible_movimientos WHERE entregado_a IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 60`)).rows.map(x => x.v),
                proveedores: (await db.query(`SELECT proveedor AS v, count(*) FROM combustible_movimientos WHERE proveedor IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 30`)).rows.map(x => x.v)
            },
            tipos_equipo: TIPOS_EQUIPO
        };
    }

    /**
     * Para el formulario de salida: por cada máquina, su última carga, cuántas
     * cargas tuvo en los últimos 90 días (para ordenar las más usadas primero),
     * y los operadores y labores de siempre (para sugerirlos).
     */
    static async _historialEquipos() {
        const ultimas = (await db.query(
            `SELECT DISTINCT ON (equipo_id) equipo_id, to_char(fecha, 'YYYY-MM-DD') AS fecha, litros, entregado_a, lectura, labor, numero_vale
               FROM combustible_movimientos WHERE tipo = 'egreso' AND NOT anulado AND equipo_id IS NOT NULL
              ORDER BY equipo_id, fecha DESC, id DESC`)).rows;
        const uso = (await db.query(
            `SELECT equipo_id, count(*)::int AS n FROM combustible_movimientos
              WHERE tipo = 'egreso' AND NOT anulado AND equipo_id IS NOT NULL AND fecha >= (now() AT TIME ZONE 'America/La_Paz')::date - 90
              GROUP BY 1`)).rows;
        const frecuentes = async (columna) => (await db.query(
            `SELECT equipo_id, ${columna} AS v, count(*)::int AS n, max(fecha) AS ultima FROM combustible_movimientos
              WHERE tipo = 'egreso' AND NOT anulado AND equipo_id IS NOT NULL AND ${columna} IS NOT NULL AND ${columna} <> ''
              GROUP BY 1, 2 ORDER BY 1, n DESC, ultima DESC`)).rows;
        const operadores = await frecuentes('entregado_a');
        const labores = await frecuentes('labor');
        const h = {};
        const de = (id) => (h[id] = h[id] || { ultima: null, cargas_90d: 0, operadores: [], labores: [] });
        ultimas.forEach(u => { de(u.equipo_id).ultima = { ...u, litros: n2(u.litros), lectura: u.lectura == null ? null : Number(u.lectura) }; });
        uso.forEach(u => { de(u.equipo_id).cargas_90d = u.n; });
        operadores.forEach(o => { const x = de(o.equipo_id); if (x.operadores.length < 5) x.operadores.push(o.v); });
        labores.forEach(o => { const x = de(o.equipo_id); if (x.labores.length < 5) x.labores.push(o.v); });
        return h;
    }

    /** Números de vale que faltan entre el primero y el último del mes (los saltos grandes se ignoran: talonario nuevo) */
    static _huecos(vales) {
        const faltan = [];
        for (let i = 1; i < vales.length; i++) {
            const salto = vales[i] - vales[i - 1];
            if (salto > 1 && salto <= 20) for (let v = vales[i - 1] + 1; v < vales[i]; v++) faltan.push(v);
        }
        return faltan.slice(0, 50);
    }

    /**
     * Consumo por equipo en el mes. Con horómetro u odómetro, el rendimiento sale
     * de la primera a la última lectura: los litros cargados en ese tramo (sin la
     * última carga, que es para lo que viene) entre lo que avanzó el medidor.
     */
    static _porEquipo(movs) {
        const grupos = new Map();
        for (const m of movs) {
            if (m.tipo !== 'egreso' || m.anulado) continue;
            const clave = m.equipo_id ? 'e' + m.equipo_id : 'sin';
            if (!grupos.has(clave)) grupos.set(clave, { equipo_id: m.equipo_id, nombre: m.equipo_nombre || 'Sin equipo asignado', tipo: m.equipo_tipo, combustible: m.combustible, medidor: m.equipo_medidor, litros: 0, cargas: 0, lecturas: [], operadores: new Set() });
            const g = grupos.get(clave);
            g.litros += m.litros; g.cargas++;
            if (m.entregado_a) g.operadores.add(m.entregado_a);
            if (m.lectura != null) g.lecturas.push({ lectura: m.lectura, litros: m.litros });
        }
        return [...grupos.values()].map(g => {
            let rendimiento = null;
            const l = g.lecturas.sort((a, b) => a.lectura - b.lectura);
            if (g.medidor && l.length >= 2) {
                const avance = l[l.length - 1].lectura - l[0].lectura;
                const litros = l.slice(0, -1).reduce((s, x) => s + x.litros, 0);
                if (avance > 0 && litros > 0) {
                    rendimiento = g.medidor === 'horometro'
                        ? { valor: n2(litros / avance), unidad: 'L/h', tramo: `${n2(avance)} h` }
                        : { valor: n2(avance / litros), unidad: 'km/L', tramo: `${n2(avance)} km` };
                }
            }
            return { equipo_id: g.equipo_id, nombre: g.nombre, tipo: g.tipo, combustible: g.combustible, litros: n2(g.litros), cargas: g.cargas, promedio: n2(g.litros / g.cargas), rendimiento, operadores: [...g.operadores] };
        }).sort((a, b) => b.litros - a.litros);
    }

    /** Registra un ingreso, un egreso (vale) o un ajuste por medición */
    static async registrar(d, usuario) {
        const combustible = d.combustible;
        if (!COMBUSTIBLES[combustible]) throw new ErrorCombustible(400, 'Elija diésel o gasolina');
        if (!['ingreso', 'egreso', 'ajuste'].includes(d.tipo)) throw new ErrorCombustible(400, 'Tipo de movimiento no válido');
        const fecha = fechaValida(d.fecha);
        if (!fecha) throw new ErrorCombustible(400, 'Indique la fecha');
        if (fecha > hoyBolivia()) throw new ErrorCombustible(400, 'La fecha no puede ser futura');

        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            // Un movimiento a la vez por tanque: el saldo y el número de vale no se cruzan
            await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, ['combustible:' + combustible]);
            const saldo = await this.saldo(combustible, null, client);
            let fila;

            if (d.tipo === 'ingreso') {
                const litros = numero(d.litros);
                if (!(litros > 0)) throw new ErrorCombustible(400, 'Indique los litros que entraron');
                if (!texto(d.proveedor)) throw new ErrorCombustible(400, 'Indique el proveedor o de dónde vino el combustible');
                fila = (await client.query(
                    `INSERT INTO combustible_movimientos (combustible, tipo, fecha, litros, proveedor, documento, precio_litro, observaciones, creado_por)
                     VALUES ($1,'ingreso',$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
                    [combustible, fecha, litros, texto(d.proveedor, 120), texto(d.documento, 60), numero(d.precio_litro), texto(d.observaciones, 1000), usuario])).rows[0];
            } else if (d.tipo === 'egreso') {
                const litros = numero(d.litros);
                if (!(litros > 0)) throw new ErrorCombustible(400, 'Indique los litros entregados');
                const vale = parseInt(d.numero_vale, 10);
                if (!(vale > 0)) throw new ErrorCombustible(400, 'Indique el número de vale');
                if (!texto(d.entregado_a)) throw new ErrorCombustible(400, 'Indique a quién se entregó');
                const equipoId = d.equipo_id ? parseInt(d.equipo_id, 10) : null;
                if (!equipoId && !texto(d.observaciones)) throw new ErrorCombustible(400, 'Elija la máquina o vehículo, o escriba en qué se usó');
                if (equipoId) {
                    const eq = (await client.query(`SELECT combustible, activo FROM combustible_equipos WHERE id = $1`, [equipoId])).rows[0];
                    if (!eq) throw new ErrorCombustible(400, 'La máquina elegida no existe');
                    if (eq.combustible !== combustible) throw new ErrorCombustible(400, `Esa máquina usa ${COMBUSTIBLES[eq.combustible].toLowerCase()}`);
                }
                if (litros > saldo + 0.001) {
                    throw new ErrorCombustible(409, `En el tanque hay ${saldo.toLocaleString('es-BO')} L de ${COMBUSTIBLES[combustible].toLowerCase()}: no alcanza para ${litros.toLocaleString('es-BO')} L. Si entró combustible, registre primero el ingreso.`);
                }
                const repetido = (await client.query(
                    `SELECT to_char(fecha, 'DD/MM/YYYY') AS f FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'egreso' AND NOT anulado AND numero_vale = $2`,
                    [combustible, vale])).rows[0];
                if (repetido) throw new ErrorCombustible(409, `El vale N° ${vale} de ${COMBUSTIBLES[combustible].toLowerCase()} ya está registrado (${repetido.f})`);
                const anulado = (await client.query(
                    `SELECT to_char(fecha, 'DD/MM/YYYY') AS f, motivo FROM combustible_vales_anulados WHERE combustible = $1 AND numero_vale = $2 AND NOT quitado`,
                    [combustible, vale])).rows[0];
                if (anulado) throw new ErrorCombustible(409, `El vale N° ${vale} de ${COMBUSTIBLES[combustible].toLowerCase()} figura como anulado (${anulado.f}: ${anulado.motivo}). Si fue un error, quite la anulación primero.`);
                fila = (await client.query(
                    `INSERT INTO combustible_movimientos (combustible, tipo, fecha, litros, numero_vale, equipo_id, entregado_a, lectura, labor, observaciones, creado_por)
                     VALUES ($1,'egreso',$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
                    [combustible, fecha, litros, vale, equipoId, texto(d.entregado_a, 120), numero(d.lectura), texto(d.labor, 160), texto(d.observaciones, 1000), usuario])).rows[0];
            } else {
                // Ajuste: se escribe cuánto se midió en el tanque y se registra la diferencia
                const medido = numero(d.medicion);
                if (medido === null || medido < 0) throw new ErrorCombustible(400, 'Indique cuántos litros se midieron en el tanque');
                const diferencia = n2(medido - saldo);
                if (diferencia === 0) throw new ErrorCombustible(400, 'La medición es igual al saldo del sistema: no hay nada que ajustar');
                if (!texto(d.observaciones)) throw new ErrorCombustible(400, 'Explique el ajuste (cómo se midió, por qué hay diferencia)');
                fila = (await client.query(
                    `INSERT INTO combustible_movimientos (combustible, tipo, fecha, litros, observaciones, creado_por)
                     VALUES ($1,'ajuste',$2,$3,$4,$5) RETURNING id`,
                    [combustible, fecha, diferencia, `Medición del tanque: ${medido} L (sistema: ${saldo} L). ${texto(d.observaciones, 900)}`, usuario])).rows[0];
            }
            await client.query('COMMIT');
            return { id: fila.id, saldo: await this.saldo(combustible) };
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            if (e.code === '23505') throw new ErrorCombustible(409, 'Ese número de vale ya está registrado');
            throw e;
        } finally {
            client.release();
        }
    }

    /** Anula un movimiento (queda en el historial, deja de contar en el saldo) */
    static async anular(id, motivo, usuario) {
        if (!texto(motivo)) throw new ErrorCombustible(400, 'Escriba el motivo de la anulación');
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            const m = (await client.query(`SELECT * FROM combustible_movimientos WHERE id = $1`, [id])).rows[0];
            if (!m) throw new ErrorCombustible(404, 'Movimiento no encontrado');
            if (m.anulado) throw new ErrorCombustible(409, 'Ese movimiento ya estaba anulado');
            await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, ['combustible:' + m.combustible]);
            // Anular un ingreso no puede dejar el tanque en negativo
            const efecto = m.tipo === 'egreso' ? Number(m.litros) : -Number(m.litros);
            const saldo = await this.saldo(m.combustible, null, client);
            if (saldo + efecto < -0.001) {
                throw new ErrorCombustible(409, `No se puede anular: el saldo quedaría en ${n2(saldo + efecto)} L. Ese combustible ya se entregó.`);
            }
            await client.query(
                `UPDATE combustible_movimientos SET anulado = TRUE, motivo_anulacion = $1, anulado_por = $2, anulado_en = now() WHERE id = $3`,
                [texto(motivo, 1000), usuario, id]);
            await client.query('COMMIT');
            return { saldo: await this.saldo(m.combustible) };
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
    }

    /**
     * Registra un vale anulado en el talonario (no entregó combustible): su número
     * deja de figurar como faltante y no se puede volver a usar.
     */
    static async anularVale(d, usuario) {
        const combustible = d.combustible;
        if (!COMBUSTIBLES[combustible]) throw new ErrorCombustible(400, 'Elija diésel o gasolina');
        const vale = parseInt(d.numero_vale, 10);
        if (!(vale > 0)) throw new ErrorCombustible(400, 'Indique el número de vale');
        const fecha = fechaValida(d.fecha);
        if (!fecha) throw new ErrorCombustible(400, 'Indique la fecha');
        if (fecha > hoyBolivia()) throw new ErrorCombustible(400, 'La fecha no puede ser futura');
        const motivo = texto(d.motivo, 1000);
        if (!motivo) throw new ErrorCombustible(400, 'Escriba el motivo (mal llenado, roto, cancelado…)');
        const nombre = COMBUSTIBLES[combustible].toLowerCase();

        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, ['combustible:' + combustible]);
            const usado = (await client.query(
                `SELECT to_char(fecha, 'DD/MM/YYYY') AS f, litros FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'egreso' AND NOT anulado AND numero_vale = $2`,
                [combustible, vale])).rows[0];
            if (usado) throw new ErrorCombustible(409, `El vale N° ${vale} de ${nombre} ya está registrado con ${n2(usado.litros)} L (${usado.f}). Si ese registro está mal, anule el movimiento desde la lista.`);
            const ya = (await client.query(
                `SELECT to_char(fecha, 'DD/MM/YYYY') AS f FROM combustible_vales_anulados WHERE combustible = $1 AND numero_vale = $2 AND NOT quitado`,
                [combustible, vale])).rows[0];
            if (ya) throw new ErrorCombustible(409, `El vale N° ${vale} de ${nombre} ya figura como anulado (${ya.f})`);
            const fila = (await client.query(
                `INSERT INTO combustible_vales_anulados (combustible, numero_vale, fecha, motivo, registrado_por) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
                [combustible, vale, fecha, motivo, usuario])).rows[0];
            await client.query('COMMIT');
            return { id: fila.id, siguiente_vale: await this.siguienteVale(combustible) };
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            if (e.code === '23505') throw new ErrorCombustible(409, `El vale N° ${vale} de ${nombre} ya figura como anulado`);
            throw e;
        } finally {
            client.release();
        }
    }

    /** Quita una anulación de vale registrada por error (queda en el historial) */
    static async quitarValeAnulado(id, motivo, usuario) {
        if (!texto(motivo)) throw new ErrorCombustible(400, 'Escriba por qué se quita la anulación');
        const r = (await db.query(
            `UPDATE combustible_vales_anulados SET quitado = TRUE, motivo_quitado = $1, quitado_por = $2, quitado_en = now()
              WHERE id = $3 AND NOT quitado RETURNING combustible`, [texto(motivo, 1000), usuario, id])).rows[0];
        if (!r) throw new ErrorCombustible(404, 'Esa anulación no existe o ya se quitó');
        return { siguiente_vale: await this.siguienteVale(r.combustible) };
    }

    // ── Reporte con filtros (PDF y Excel) ────────────────────────────────────
    /**
     * f: { desde, hasta, combustible: todos|diesel|gasolina, tipo: todos|ingreso|egreso|ajuste,
     *      equipo_id, persona, proveedor, anulados: bool, orden: fecha|vale|maquina }
     * El saldo del tanque de cada fila se calcula con TODOS los movimientos (no solo
     * los filtrados), así que siempre es el saldo real después de ese movimiento.
     */
    static async reporte(f = {}) {
        const hoy = hoyBolivia();
        const desde = fechaValida(f.desde) || `${hoy.slice(0, 7)}-01`;
        const hasta = fechaValida(f.hasta) || hoy;
        if (hasta < desde) throw new ErrorCombustible(400, 'La fecha "hasta" es anterior a "desde"');
        if ((Date.parse(hasta) - Date.parse(desde)) / 86400000 > 731) throw new ErrorCombustible(400, 'El periodo puede ser de hasta 2 años');
        const combustibles = COMBUSTIBLES[f.combustible] ? [f.combustible] : Object.keys(COMBUSTIBLES);
        const tipo = ['ingreso', 'egreso', 'ajuste'].includes(f.tipo) ? f.tipo : null;
        const equipoId = parseInt(f.equipo_id, 10) || null;
        const persona = texto(f.persona, 120);
        const proveedor = texto(f.proveedor, 120);
        const anulados = f.anulados === true || f.anulados === 'true' || f.anulados === '1';
        const orden = ['fecha', 'vale', 'maquina'].includes(f.orden) ? f.orden : 'fecha';

        // Todos los movimientos del periodo de esos tanques (para el saldo corrido)
        const todos = (await db.query(
            `SELECT m.*, to_char(m.fecha, 'YYYY-MM-DD') AS fecha, e.nombre AS equipo_nombre, e.tipo AS equipo_tipo,
                    e.medidor AS equipo_medidor, e.placa AS equipo_placa
               FROM combustible_movimientos m LEFT JOIN combustible_equipos e ON e.id = m.equipo_id
              WHERE m.combustible = ANY($1) AND m.fecha BETWEEN $2 AND $3
              ORDER BY m.fecha, m.tipo DESC, m.numero_vale NULLS FIRST, m.id`, [combustibles, desde, hasta])).rows
            .map(m => ({ ...m, litros: n2(m.litros), precio_litro: m.precio_litro == null ? null : Number(m.precio_litro), lectura: m.lectura == null ? null : Number(m.lectura) }));

        const diaAntes = new Date(Date.parse(desde) - 86400000).toISOString().slice(0, 10);
        const valesAnulados = await this.valesAnulados(desde, hasta, combustibles);
        const tanques = {};
        const corrido = {};
        for (const c of combustibles) {
            const inicial = await this.saldo(c, diaAntes);
            corrido[c] = inicial;
            const delPeriodo = todos.filter(m => m.combustible === c && !m.anulado);
            const suma = (t) => n2(delPeriodo.filter(m => m.tipo === t).reduce((s, m) => s + m.litros, 0));
            const usados = delPeriodo.filter(m => m.tipo === 'egreso').map(m => m.numero_vale);
            const anuladosC = valesAnulados.filter(a => a.combustible === c);
            const vales = [...usados, ...anuladosC.map(a => a.numero_vale)].sort((a, b) => a - b);
            tanques[c] = {
                nombre: COMBUSTIBLES[c], saldo_inicial: inicial, ingresos: suma('ingreso'), egresos: suma('egreso'), ajustes: suma('ajuste'),
                saldo_final: await this.saldo(c, hasta), vales: usados.length, vales_faltantes: this._huecos(vales), vales_anulados: anuladosC
            };
        }
        for (const m of todos) {
            if (m.anulado) { m.saldo_tanque = null; continue; }
            corrido[m.combustible] = n2(corrido[m.combustible] + (m.tipo === 'egreso' ? -m.litros : m.litros));
            m.saldo_tanque = corrido[m.combustible];
        }

        const contiene = (v, q) => !q || String(v || '').toLowerCase().includes(q.toLowerCase());
        const movimientos = todos.filter(m =>
            (anulados || !m.anulado) && (!tipo || m.tipo === tipo) && (!equipoId || m.equipo_id === equipoId) &&
            contiene(m.entregado_a, persona) && (!proveedor || (m.tipo === 'ingreso' && contiene(m.proveedor, proveedor))));
        if (orden === 'vale') movimientos.sort((a, b) => a.combustible.localeCompare(b.combustible) || (a.numero_vale ?? -1) - (b.numero_vale ?? -1) || a.fecha.localeCompare(b.fecha));
        if (orden === 'maquina') movimientos.sort((a, b) => String(a.equipo_nombre || a.proveedor || '~').localeCompare(String(b.equipo_nombre || b.proveedor || '~')) || a.fecha.localeCompare(b.fecha) || a.id - b.id);

        const validos = movimientos.filter(m => !m.anulado);
        const sumaTipo = (t) => n2(validos.filter(m => m.tipo === t).reduce((s, m) => s + m.litros, 0));

        // Por persona (quien recibió el combustible)
        const personas = new Map();
        for (const m of validos.filter(x => x.tipo === 'egreso')) {
            const k = (m.entregado_a || 'Sin indicar').trim();
            if (!personas.has(k.toUpperCase())) personas.set(k.toUpperCase(), { persona: k, cargas: 0, diesel: 0, gasolina: 0, maquinas: new Set() });
            const p = personas.get(k.toUpperCase());
            p.cargas++; p[m.combustible] = n2(p[m.combustible] + m.litros);
            if (m.equipo_nombre) p.maquinas.add(m.equipo_nombre);
        }
        // Por proveedor (compras)
        const proveedores = new Map();
        for (const m of validos.filter(x => x.tipo === 'ingreso')) {
            const k = `${m.combustible}|${(m.proveedor || 'Sin indicar').trim().toUpperCase()}`;
            if (!proveedores.has(k)) proveedores.set(k, { proveedor: (m.proveedor || 'Sin indicar').trim(), combustible: m.combustible, ingresos: 0, litros: 0, monto: 0, litros_con_precio: 0, documentos: [] });
            const p = proveedores.get(k);
            p.ingresos++; p.litros = n2(p.litros + m.litros);
            if (m.precio_litro) { p.monto = n2(p.monto + m.litros * m.precio_litro); p.litros_con_precio = n2(p.litros_con_precio + m.litros); }
            if (m.documento) p.documentos.push(m.documento);
        }

        const equipo = equipoId ? (await db.query(`SELECT nombre FROM combustible_equipos WHERE id = $1`, [equipoId])).rows[0] : null;
        const filtros = [
            combustibles.length === 1 ? COMBUSTIBLES[combustibles[0]] : 'Diésel y gasolina',
            tipo ? { ingreso: 'Solo ingresos', egreso: 'Solo salidas (vales)', ajuste: 'Solo ajustes' }[tipo] : 'Todos los movimientos',
            equipo ? `Máquina: ${equipo.nombre}` : null,
            persona ? `Entregado a: ${persona}` : null,
            proveedor ? `Proveedor: ${proveedor}` : null,
            anulados ? 'Incluye anulados' : null,
            { fecha: 'Ordenado por fecha', vale: 'Ordenado por N° de vale', maquina: 'Ordenado por máquina' }[orden]
        ].filter(Boolean);

        return {
            desde, hasta, combustibles, orden, filtros, tanques, movimientos,
            filtrado: !!(tipo || equipoId || persona || proveedor),
            totales: {
                movimientos: validos.length, ingresos: sumaTipo('ingreso'), egresos: sumaTipo('egreso'), ajustes: sumaTipo('ajuste'),
                vales: validos.filter(m => m.tipo === 'egreso').length, anulados: movimientos.filter(m => m.anulado).length,
                monto_compras: n2([...proveedores.values()].reduce((s, p) => s + p.monto, 0))
            },
            por_equipo: this._porEquipo(validos),
            por_persona: [...personas.values()].map(p => ({ ...p, total: n2(p.diesel + p.gasolina), maquinas: [...p.maquinas] })).sort((a, b) => b.total - a.total),
            por_proveedor: [...proveedores.values()].sort((a, b) => b.litros - a.litros),
            anulados_periodo: todos.filter(m => m.anulado && (!tipo || m.tipo === tipo)),
            vales_anulados: valesAnulados
        };
    }

    /** El mismo reporte en Excel: una hoja por sección */
    static async reporteExcel(f = {}, usuario = '') {
        const r = await this.reporte(f);
        const libro = XLSX.utils.book_new();
        const fmt = (d) => d.split('-').reverse().join('/');
        const hoja = (nombre, filas, anchos) => {
            const h = XLSX.utils.json_to_sheet(filas.length ? filas : [{ 'Sin datos': 'No hay datos con estos filtros' }]);
            if (anchos) h['!cols'] = anchos.map(w => ({ wch: w }));
            XLSX.utils.book_append_sheet(libro, h, nombre);
        };
        hoja('Resumen', [
            ...Object.values(r.tanques).map(t => ({
                'Combustible': t.nombre, 'Saldo al inicio': t.saldo_inicial, 'Ingresos': t.ingresos, 'Salidas': t.egresos,
                'Ajustes': t.ajustes, 'Saldo al cierre': t.saldo_final, 'Vales': t.vales, 'Vales que faltan': t.vales_faltantes.join(', '),
                'Vales anulados': t.vales_anulados.map(a => a.numero_vale).join(', ')
            })),
            {}, { 'Combustible': `Periodo ${fmt(r.desde)} al ${fmt(r.hasta)}` }, { 'Combustible': 'Filtros: ' + r.filtros.join(' · ') },
            { 'Combustible': `Generado por ${usuario || 'el sistema'} el ${new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}` }
        ], [14, 14, 11, 11, 10, 14, 8, 30, 24]);
        if (r.vales_anulados.length) {
            hoja('Vales anulados', r.vales_anulados.map(a => ({
                'Combustible': COMBUSTIBLES[a.combustible], 'Vale N°': a.numero_vale, 'Fecha': fmt(a.fecha), 'Motivo': a.motivo, 'Registró': a.registrado_por
            })), [11, 8, 11, 50, 22]);
        }
        hoja('Movimientos', r.movimientos.map(m => ({
            'Fecha': fmt(m.fecha), 'Combustible': COMBUSTIBLES[m.combustible],
            'Movimiento': { ingreso: 'Ingreso', egreso: 'Salida', ajuste: 'Ajuste' }[m.tipo], 'Vale N°': m.numero_vale,
            'Litros': m.tipo === 'egreso' ? -m.litros : m.litros, 'Saldo del tanque': m.saldo_tanque,
            'Máquina / proveedor': m.tipo === 'ingreso' ? m.proveedor : m.equipo_nombre, 'Placa': m.equipo_placa,
            'Entregado a': m.entregado_a, 'Labor': m.labor, 'Lectura': m.lectura, 'Documento': m.documento,
            'Precio por litro': m.precio_litro, 'Observaciones': m.observaciones, 'Registró': m.creado_por,
            'Anulado': m.anulado ? `Sí: ${m.motivo_anulacion || ''} (${m.anulado_por || ''})` : ''
        })), [11, 11, 10, 8, 9, 14, 30, 10, 20, 18, 9, 12, 10, 34, 18, 30]);
        hoja('Por máquina', r.por_equipo.map(e => ({
            'Máquina / vehículo': e.nombre, 'Combustible': COMBUSTIBLES[e.combustible], 'Cargas': e.cargas, 'Litros': e.litros,
            'Promedio por carga': e.promedio, 'Rendimiento': e.rendimiento ? `${e.rendimiento.valor} ${e.rendimiento.unidad}` : '',
            'Operadores': e.operadores.join(', ')
        })), [32, 11, 8, 10, 12, 14, 40]);
        hoja('Por persona', r.por_persona.map(p => ({
            'Entregado a': p.persona, 'Cargas': p.cargas, 'Diésel (L)': p.diesel, 'Gasolina (L)': p.gasolina, 'Total (L)': p.total, 'Máquinas': p.maquinas.join(', ')
        })), [24, 8, 11, 12, 10, 50]);
        hoja('Compras', r.por_proveedor.map(p => ({
            'Proveedor': p.proveedor, 'Combustible': COMBUSTIBLES[p.combustible], 'Ingresos': p.ingresos, 'Litros': p.litros,
            'Monto (Bs)': p.monto || null, 'Precio promedio (Bs/L)': p.litros_con_precio ? n2(p.monto / p.litros_con_precio) : null,
            'Documentos': p.documentos.join(', ')
        })), [26, 11, 9, 10, 12, 18, 40]);
        const nombre = `reporte_combustible_${r.desde}_al_${r.hasta}.xlsx`;
        return { buffer: XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }), nombre };
    }

    // ── Equipos ──────────────────────────────────────────────────────────────
    static _datosEquipo(b) {
        const d = {
            nombre: texto(b.nombre, 120), tipo: TIPOS_EQUIPO.includes(b.tipo) ? b.tipo : 'otro',
            combustible: COMBUSTIBLES[b.combustible] ? b.combustible : null,
            placa: texto(b.placa, 20), propietario: texto(b.propietario, 120),
            medidor: ['horometro', 'odometro'].includes(b.medidor) ? b.medidor : null,
            activo: b.activo === undefined ? true : !!b.activo && b.activo !== 'false',
            observaciones: texto(b.observaciones, 1000)
        };
        if (!d.nombre) throw new ErrorCombustible(400, 'Escriba el nombre de la máquina o vehículo');
        if (!d.combustible) throw new ErrorCombustible(400, 'Elija si usa diésel o gasolina');
        return d;
    }

    static async crearEquipo(b) {
        const d = this._datosEquipo(b);
        try {
            return (await db.query(
                `INSERT INTO combustible_equipos (nombre, tipo, combustible, placa, propietario, medidor, activo, observaciones)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
                [d.nombre, d.tipo, d.combustible, d.placa, d.propietario, d.medidor, d.activo, d.observaciones])).rows[0];
        } catch (e) {
            if (e.code === '23505') throw new ErrorCombustible(409, `Ya existe "${d.nombre}"`);
            throw e;
        }
    }

    static async editarEquipo(id, b) {
        const d = this._datosEquipo(b);
        // No se le cambia el combustible a un equipo que ya tiene vales del otro
        const otro = (await db.query(`SELECT 1 FROM combustible_movimientos WHERE equipo_id = $1 AND combustible <> $2 AND NOT anulado LIMIT 1`, [id, d.combustible])).rows[0];
        if (otro) throw new ErrorCombustible(409, 'Ese equipo ya tiene vales del otro combustible: no se le puede cambiar');
        try {
            const r = (await db.query(
                `UPDATE combustible_equipos SET nombre=$1, tipo=$2, combustible=$3, placa=$4, propietario=$5, medidor=$6, activo=$7, observaciones=$8, updated_at=now()
                  WHERE id=$9 RETURNING *`,
                [d.nombre, d.tipo, d.combustible, d.placa, d.propietario, d.medidor, d.activo, d.observaciones, id])).rows[0];
            if (!r) throw new ErrorCombustible(404, 'Equipo no encontrado');
            return r;
        } catch (e) {
            if (e.code === '23505') throw new ErrorCombustible(409, `Ya existe "${d.nombre}"`);
            throw e;
        }
    }

    // ── Excel del mes, con el formato del balance de siempre ────────────────
    static async excel(mesTexto, usuario = '') {
        const r = await this.resumen(mesTexto);
        const { dias } = rangoMes(r.mes);
        const libro = XLSX.utils.book_new();
        const nombreMes = new Date(Date.parse(r.desde + 'T12:00:00Z')).toLocaleDateString('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
        const diasCols = Array.from({ length: dias }, (_, i) => String(i + 1));
        const dia = (f) => Number(f.slice(8, 10));

        for (const c of Object.keys(COMBUSTIBLES)) {
            const t = r.tanques[c];
            const movs = r.movimientos.filter(m => m.combustible === c && !m.anulado);
            const filaLitros = (m, base) => {
                const fila = [...base, ...diasCols.map(() => null)];
                fila[base.length + dia(m.fecha) - 1] = m.litros;
                fila.push(m.litros);
                return fila;
            };
            const porDia = (lista, signo = 1) => diasCols.map((_, i) => n2(lista.filter(m => dia(m.fecha) === i + 1).reduce((s, m) => s + signo * m.litros, 0)));
            const ingresos = movs.filter(m => m.tipo === 'ingreso');
            const egresos = movs.filter(m => m.tipo === 'egreso');
            const ajustes = movs.filter(m => m.tipo === 'ajuste');
            const fmt = (f) => f.split('-').reverse().join('/');

            const aoa = [
                ['BALANCE DE COMBUSTIBLE Y LUBRICANTES', null, null, null, null, ...diasCols.map(() => null), 'Código: RV.FADM.01.2'],
                [t.nombre.toUpperCase() + ' — ' + nombreMes],
                [`Generado por el ERP LaSierra360${usuario ? ' · ' + usuario : ''} · ${new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}`],
                [],
                ['INGRESOS', null, null, null, null, 'CANTIDAD DE LITROS POR DÍA DEL MES'],
                ['PLACA', 'FECHA', 'HOJA DE RUTA', 'SURTIDOR / PROVEEDOR', 'OBSERVACIONES', ...diasCols, 'LTS'],
                [null, null, null, null, 'Saldo anterior', ...diasCols.map((_, i) => (i === 0 ? t.saldo_inicial_mes : null)), t.saldo_inicial_mes],
                ...ingresos.map(m => filaLitros(m, [null, fmt(m.fecha), m.documento, m.proveedor, m.observaciones])),
                ['TOTAL INGRESO POR DÍA', null, null, null, null, ...porDia(ingresos), t.ingresos_mes],
                [],
                ['EGRESOS', null, null, null, null, 'CANTIDAD DE LITROS POR DÍA DEL MES'],
                ['PLACA', 'FECHA', 'VALE N°', 'ENTREGADO A', 'MÁQUINA / OBSERVACIONES', ...diasCols, 'LTS'],
                ...egresos.map(m => filaLitros(m, [m.equipo_placa, fmt(m.fecha), m.numero_vale, m.entregado_a,
                    [m.equipo_nombre, m.labor, m.lectura != null ? `${m.equipo_medidor === 'odometro' ? 'km' : 'horómetro'} ${m.lectura}` : null, m.observaciones].filter(Boolean).join(' · ')])),
                ['TOTAL EGRESOS POR DÍA', null, null, null, null, ...porDia(egresos), t.egresos_mes]
            ];
            if (ajustes.length) {
                aoa.push([], ['AJUSTES POR MEDICIÓN DEL TANQUE'], ['', 'FECHA', '', '', 'DETALLE', ...diasCols, 'LTS']);
                ajustes.forEach(m => aoa.push(filaLitros(m, [null, fmt(m.fecha), null, null, m.observaciones])));
            }
            // Saldo al cierre de cada día
            let corrido = t.saldo_inicial_mes;
            const saldos = diasCols.map((_, i) => {
                corrido = n2(corrido + movs.filter(m => dia(m.fecha) === i + 1).reduce((s, m) => s + (m.tipo === 'egreso' ? -m.litros : m.litros), 0));
                return corrido;
            });
            aoa.push(['SALDO A LA FECHA', null, null, null, null, ...saldos, t.saldo_fin_mes]);
            if (t.vales_anulados.length) {
                aoa.push([], ['VALES ANULADOS EN EL TALONARIO'], ['', 'FECHA', 'VALE N°', 'REGISTRÓ', 'MOTIVO']);
                t.vales_anulados.forEach(a => aoa.push([null, fmt(a.fecha), a.numero_vale, a.registrado_por, a.motivo]));
            }
            if (t.vales_faltantes.length) aoa.push([], [`Vales que faltan en la numeración: ${t.vales_faltantes.join(', ')}`]);

            const h = XLSX.utils.aoa_to_sheet(aoa);
            h['!cols'] = [{ wch: 10 }, { wch: 11 }, { wch: 10 }, { wch: 22 }, { wch: 40 }, ...diasCols.map(() => ({ wch: 6 })), { wch: 10 }];
            h['!freeze'] = { xSplit: 5, ySplit: 6 };
            XLSX.utils.book_append_sheet(libro, h, t.nombre);
        }

        const porEquipo = r.por_equipo.map(e => ({
            'Máquina / vehículo': e.nombre, 'Combustible': COMBUSTIBLES[e.combustible], 'Cargas': e.cargas, 'Litros': e.litros,
            'Promedio por carga': e.promedio, 'Rendimiento': e.rendimiento ? `${e.rendimiento.valor} ${e.rendimiento.unidad}` : '',
            'Tramo medido': e.rendimiento ? e.rendimiento.tramo : '', 'Operadores': e.operadores.join(', ')
        }));
        const hEq = XLSX.utils.json_to_sheet(porEquipo.length ? porEquipo : [{ 'Sin datos': 'No hubo salidas este mes' }]);
        hEq['!cols'] = [{ wch: 34 }, { wch: 11 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 40 }];
        XLSX.utils.book_append_sheet(libro, hEq, 'Por equipo');

        const todos = r.movimientos.map(m => ({
            'Fecha': m.fecha.split('-').reverse().join('/'), 'Combustible': COMBUSTIBLES[m.combustible],
            'Tipo': { ingreso: 'Ingreso', egreso: 'Salida', ajuste: 'Ajuste' }[m.tipo], 'Vale N°': m.numero_vale,
            'Litros': m.tipo === 'egreso' ? -m.litros : m.litros, 'Proveedor / Entregado a': m.proveedor || m.entregado_a,
            'Máquina': m.equipo_nombre, 'Labor': m.labor, 'Lectura': m.lectura, 'Documento': m.documento,
            'Precio por litro': m.precio_litro, 'Observaciones': m.observaciones, 'Registró': m.creado_por,
            'Anulado': m.anulado ? `Sí: ${m.motivo_anulacion || ''} (${m.anulado_por || ''})` : ''
        }));
        const hMov = XLSX.utils.json_to_sheet(todos.length ? todos : [{ 'Sin datos': 'No hubo movimientos este mes' }]);
        XLSX.utils.book_append_sheet(libro, hMov, 'Movimientos');

        return { buffer: XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }), nombre: `balance_combustible_${r.mes}.xlsx` };
    }
}

CombustibleService.ErrorCombustible = ErrorCombustible;
module.exports = CombustibleService;

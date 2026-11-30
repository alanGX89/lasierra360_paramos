/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PERSONAL Y COMEDOR — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Comensales   · personal interno, externo (de una empresa: se le cobra), grupos
 *                (cuadrillas, equipos de cosecha) y visitas
 * Planilla     · por día y comida (desayuno, almuerzo, cena), quién comió; en un
 *                grupo, cuántos. Se marca tocando: cada toque se guarda solo.
 * Víveres      · compras (con factura y precio), salidas a la cocina, ajustes por
 *                conteo; saldo y costo promedio de cada producto
 * Costos       · costo por ración = víveres que salieron a la cocina ÷ raciones
 *                del periodo; a cada empresa externa, sus raciones × ese costo
 * Tablas de la migración 036.
 */
'use strict';

const XLSX = require('xlsx');
const db = require('../config/database');

const COMIDAS = ['desayuno', 'almuerzo', 'cena'];
const NOMBRE_COMIDA = { desayuno: 'Desayuno', almuerzo: 'Almuerzo', cena: 'Cena' };
const TIPOS = { interno: 'Interno', externo: 'Externo', visita: 'Visita' };
const UNIDADES = ['kg', 'g', 'L', 'unidad', 'paquete', 'lata', 'bolsa', 'caja', 'docena', 'arroba', 'quintal'];
const CATEGORIAS = ['abarrotes', 'carnes', 'verduras', 'frutas', 'lácteos', 'panadería', 'bebidas', 'condimentos', 'limpieza', 'gas', 'otros'];

class ErrorComedor extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const n2 = (v) => Math.round(Number(v || 0) * 100) / 100;
const n3 = (v) => Math.round(Number(v || 0) * 1000) / 1000;
const texto = (v, max = 150) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);
const numero = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));
const fechaValida = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(String(v).slice(0, 10)) ? String(v).slice(0, 10) : null);
const hoyBolivia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const diaAntes = (iso) => new Date(Date.parse(iso + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
const comidasDe = (v) => String(v || '').split(',').map(s => s.trim()).filter(c => COMIDAS.includes(c));

class ComedorService {
    static get COMIDAS() { return COMIDAS; }

    // ── Comensales ──────────────────────────────────────────────────────────
    static async comensales({ todos = false } = {}) {
        return (await db.query(
            `SELECT * FROM comedor_comensales ${todos ? '' : 'WHERE activo'} ORDER BY activo DESC, tipo, empresa NULLS FIRST, nombre`)).rows;
    }

    static _datosComensal(b) {
        const d = {
            nombre: texto(b.nombre), tipo: TIPOS[b.tipo] ? b.tipo : null,
            es_grupo: b.es_grupo === true || b.es_grupo === 'true' || b.es_grupo === 'on',
            personas: parseInt(b.personas, 10) || 1, empresa: texto(b.empresa), cargo: texto(b.cargo, 120), ci: texto(b.ci, 30),
            comidas: (Array.isArray(b.comidas) ? b.comidas : comidasDe(b.comidas)).filter(c => COMIDAS.includes(c)).join(','),
            activo: b.activo === undefined ? true : !(b.activo === false || b.activo === 'false'),
            observaciones: texto(b.observaciones, 1000)
        };
        if (!d.nombre) throw new ErrorComedor(400, d.es_grupo ? 'Escriba el nombre del grupo' : 'Escriba el nombre');
        if (!d.tipo) throw new ErrorComedor(400, 'Elija si es interno, externo o visita');
        if (d.tipo === 'externo' && !d.empresa) throw new ErrorComedor(400, 'Indique la empresa del personal externo (a quién se le cobra)');
        if (!d.es_grupo) d.personas = 1;
        if (d.personas > 500) throw new ErrorComedor(400, 'Un grupo puede tener hasta 500 personas');
        if (!d.comidas) d.comidas = COMIDAS.join(',');
        return d;
    }

    static async crearComensal(b) {
        const d = this._datosComensal(b);
        // No dos comensales activos iguales (las visitas sí pueden repetirse de nombre)
        if (d.tipo !== 'visita') {
            const igual = (await db.query(
                `SELECT 1 FROM comedor_comensales WHERE activo AND upper(nombre) = upper($1) AND tipo = $2 AND COALESCE(upper(empresa), '') = COALESCE(upper($3), '')`,
                [d.nombre, d.tipo, d.empresa])).rows[0];
            if (igual) throw new ErrorComedor(409, `"${d.nombre}" ya está en la lista`);
        }
        return (await db.query(
            `INSERT INTO comedor_comensales (nombre, tipo, es_grupo, personas, empresa, cargo, ci, comidas, activo, observaciones)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
            [d.nombre, d.tipo, d.es_grupo, d.personas, d.empresa, d.cargo, d.ci, d.comidas, d.activo, d.observaciones])).rows[0];
    }

    static async editarComensal(id, b) {
        const d = this._datosComensal(b);
        const r = (await db.query(
            `UPDATE comedor_comensales SET nombre=$1, tipo=$2, es_grupo=$3, personas=$4, empresa=$5, cargo=$6, ci=$7, comidas=$8, activo=$9, observaciones=$10, updated_at=now()
              WHERE id=$11 RETURNING *`,
            [d.nombre, d.tipo, d.es_grupo, d.personas, d.empresa, d.cargo, d.ci, d.comidas, d.activo, d.observaciones, id])).rows[0];
        if (!r) throw new ErrorComedor(404, 'Comensal no encontrado');
        return r;
    }

    // ── Planilla del día ────────────────────────────────────────────────────
    static async _totalesDia(fecha, conexion = db) {
        const filas = (await conexion.query(
            `SELECT comida, tipo, SUM(cantidad)::int AS n FROM comedor_raciones WHERE fecha = $1 GROUP BY 1, 2`, [fecha])).rows;
        const t = { total: 0, por_comida: {}, por_tipo: {} };
        COMIDAS.forEach(c => { t.por_comida[c] = 0; });
        Object.keys(TIPOS).forEach(k => { t.por_tipo[k] = 0; });
        filas.forEach(f => { t.total += f.n; t.por_comida[f.comida] += f.n; t.por_tipo[f.tipo] += f.n; });
        return t;
    }

    /** Todo lo de la planilla: comensales activos (y los inactivos que comieron ese día), raciones y totales */
    static async dia(fechaTexto) {
        const fecha = fechaValida(fechaTexto) || hoyBolivia();
        const raciones = (await db.query(`SELECT comensal_id, comida, cantidad FROM comedor_raciones WHERE fecha = $1`, [fecha])).rows;
        const ids = [...new Set(raciones.map(r => r.comensal_id))];
        // Las visitas aparecen la semana en que llegaron o comieron; las que ya se fueron no llenan la planilla
        const comensales = (await db.query(
            `SELECT c.* FROM comedor_comensales c
              WHERE c.id = ANY($1)
                 OR (c.activo AND (c.tipo <> 'visita'
                     OR (c.created_at AT TIME ZONE 'America/La_Paz')::date BETWEEN $2::date - 7 AND $2::date
                     OR EXISTS (SELECT 1 FROM comedor_raciones r WHERE r.comensal_id = c.id AND r.fecha BETWEEN $2::date - 7 AND $2::date)))
              ORDER BY c.tipo, c.empresa NULLS FIRST, c.es_grupo DESC, c.nombre`, [ids, fecha])).rows;
        const ayer = diaAntes(fecha);
        const ayerN = (await db.query(`SELECT COALESCE(SUM(cantidad), 0)::int AS n FROM comedor_raciones WHERE fecha = $1`, [ayer])).rows[0].n;
        return { fecha, ayer, raciones_ayer: ayerN, comidas: COMIDAS, comensales, raciones, totales: await this._totalesDia(fecha) };
    }

    /** Marca (o desmarca con cantidad 0) una comida de un comensal en un día */
    static async marcar({ fecha, comida, comensal_id, cantidad }, usuario) {
        const f = fechaValida(fecha);
        if (!f) throw new ErrorComedor(400, 'Fecha no válida');
        if (f > hoyBolivia()) throw new ErrorComedor(400, 'No se registran raciones de días que todavía no llegan');
        if (!COMIDAS.includes(comida)) throw new ErrorComedor(400, 'Comida no válida');
        const c = (await db.query(`SELECT id, tipo, empresa, personas, es_grupo FROM comedor_comensales WHERE id = $1`, [parseInt(comensal_id, 10)])).rows[0];
        if (!c) throw new ErrorComedor(404, 'Comensal no encontrado');
        const n = parseInt(cantidad, 10) || 0;
        if (n < 0 || n > 1000) throw new ErrorComedor(400, 'Cantidad no válida');
        if (!c.es_grupo && n > 1) throw new ErrorComedor(400, 'Una persona come una ración por comida');
        if (n === 0) {
            await db.query(`DELETE FROM comedor_raciones WHERE fecha = $1 AND comida = $2 AND comensal_id = $3`, [f, comida, c.id]);
        } else {
            await db.query(
                `INSERT INTO comedor_raciones (fecha, comida, comensal_id, cantidad, tipo, empresa, registrado_por)
                 VALUES ($1,$2,$3,$4,$5,$6,$7)
                 ON CONFLICT (fecha, comida, comensal_id) DO UPDATE SET cantidad = EXCLUDED.cantidad, registrado_por = EXCLUDED.registrado_por, updated_at = now()`,
                [f, comida, c.id, n, c.tipo, c.empresa, usuario]);
        }
        return { totales: await this._totalesDia(f) };
    }

    /**
     * Varias marcas de una vez (botón "todos" de una sección, o "copiar de ayer").
     * marcas: [{ comensal_id, comida, cantidad }]; no pisa lo que ya está marcado si soloVacios.
     */
    static async marcarVarios(fecha, marcas, usuario, { soloVacios = false } = {}) {
        const f = fechaValida(fecha);
        if (!f) throw new ErrorComedor(400, 'Fecha no válida');
        if (f > hoyBolivia()) throw new ErrorComedor(400, 'No se registran raciones de días que todavía no llegan');
        const client = await db.getClient();
        let hechas = 0;
        try {
            await client.query('BEGIN');
            const comensales = new Map((await client.query(`SELECT id, tipo, empresa, es_grupo FROM comedor_comensales WHERE id = ANY($1)`,
                [[...new Set(marcas.map(m => parseInt(m.comensal_id, 10)))]])).rows.map(c => [c.id, c]));
            for (const m of marcas) {
                const c = comensales.get(parseInt(m.comensal_id, 10));
                if (!c || !COMIDAS.includes(m.comida)) continue;
                const n = c.es_grupo ? Math.max(0, Math.min(1000, parseInt(m.cantidad, 10) || 0)) : (parseInt(m.cantidad, 10) > 0 ? 1 : 0);
                if (n === 0) {
                    if (soloVacios) continue;
                    hechas += (await client.query(`DELETE FROM comedor_raciones WHERE fecha = $1 AND comida = $2 AND comensal_id = $3`, [f, m.comida, c.id])).rowCount;
                    continue;
                }
                const r = await client.query(
                    `INSERT INTO comedor_raciones (fecha, comida, comensal_id, cantidad, tipo, empresa, registrado_por)
                     VALUES ($1,$2,$3,$4,$5,$6,$7)
                     ON CONFLICT (fecha, comida, comensal_id) DO ${soloVacios ? 'NOTHING' : 'UPDATE SET cantidad = EXCLUDED.cantidad, registrado_por = EXCLUDED.registrado_por, updated_at = now()'}`,
                    [f, m.comida, c.id, n, c.tipo, c.empresa, usuario]);
                hechas += r.rowCount;
            }
            await client.query('COMMIT');
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
        return { hechas, totales: await this._totalesDia(f) };
    }

    /** Copia las raciones de otro día (por defecto, el anterior) a los comensales que siguen activos; no pisa lo ya marcado */
    static async copiarDia(fecha, desde, usuario) {
        const f = fechaValida(fecha);
        const origen = fechaValida(desde) || (f && diaAntes(f));
        if (!f || !origen) throw new ErrorComedor(400, 'Fecha no válida');
        const marcas = (await db.query(
            `SELECT r.comensal_id, r.comida, r.cantidad FROM comedor_raciones r JOIN comedor_comensales c ON c.id = r.comensal_id
              WHERE r.fecha = $1 AND c.activo AND c.tipo <> 'visita'`, [origen])).rows;
        if (!marcas.length) throw new ErrorComedor(404, `El ${origen.split('-').reverse().join('/')} no tiene raciones para copiar`);
        return this.marcarVarios(f, marcas, usuario, { soloVacios: true });
    }

    // ── Víveres ─────────────────────────────────────────────────────────────
    static async viveres() {
        const productos = (await db.query(
            `SELECT p.*,
                    COALESCE(SUM(CASE m.tipo WHEN 'salida' THEN -m.cantidad ELSE m.cantidad END) FILTER (WHERE NOT m.anulado), 0) AS saldo,
                    SUM(m.cantidad * m.precio_unitario) FILTER (WHERE m.tipo = 'ingreso' AND NOT m.anulado AND m.precio_unitario IS NOT NULL)
                      / NULLIF(SUM(m.cantidad) FILTER (WHERE m.tipo = 'ingreso' AND NOT m.anulado AND m.precio_unitario IS NOT NULL), 0) AS costo_promedio,
                    to_char(MAX(m.fecha) FILTER (WHERE m.tipo = 'ingreso' AND NOT m.anulado), 'YYYY-MM-DD') AS ultima_compra,
                    COUNT(m.id) FILTER (WHERE m.tipo = 'salida' AND NOT m.anulado AND m.fecha >= (now() AT TIME ZONE 'America/La_Paz')::date - 30)::int AS salidas_30d
               FROM comedor_productos p LEFT JOIN comedor_movimientos m ON m.producto_id = p.id
              GROUP BY p.id ORDER BY p.activo DESC, p.categoria, p.nombre`)).rows
            .map(p => ({ ...p, saldo: n3(p.saldo), minimo: p.minimo == null ? null : Number(p.minimo), costo_promedio: p.costo_promedio == null ? null : n2(p.costo_promedio) }));
        const movimientos = (await db.query(
            `SELECT m.*, to_char(m.fecha, 'YYYY-MM-DD') AS fecha, p.nombre AS producto, p.unidad
               FROM comedor_movimientos m JOIN comedor_productos p ON p.id = m.producto_id
              WHERE m.fecha >= (now() AT TIME ZONE 'America/La_Paz')::date - 60
              ORDER BY m.fecha DESC, m.registro DESC, m.id`)).rows
            .map(m => ({ ...m, cantidad: n3(m.cantidad), precio_unitario: m.precio_unitario == null ? null : Number(m.precio_unitario) }));
        const proveedores = (await db.query(`SELECT proveedor AS v, count(*) FROM comedor_movimientos WHERE proveedor IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 30`)).rows.map(r => r.v);
        return { productos, movimientos, proveedores, unidades: UNIDADES, categorias: CATEGORIAS };
    }

    static _datosProducto(b) {
        const d = {
            nombre: texto(b.nombre, 120), unidad: texto(b.unidad, 20) || 'kg', categoria: CATEGORIAS.includes(b.categoria) ? b.categoria : 'otros',
            minimo: numero(b.minimo), activo: b.activo === undefined ? true : !(b.activo === false || b.activo === 'false')
        };
        if (!d.nombre) throw new ErrorComedor(400, 'Escriba el nombre del producto');
        return d;
    }

    static async crearProducto(b, conexion = db) {
        const d = this._datosProducto(b);
        try {
            return (await conexion.query(
                `INSERT INTO comedor_productos (nombre, unidad, categoria, minimo, activo) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
                [d.nombre, d.unidad, d.categoria, d.minimo, d.activo])).rows[0];
        } catch (e) {
            if (e.code === '23505') throw new ErrorComedor(409, `Ya existe el producto "${d.nombre}"`);
            throw e;
        }
    }

    static async editarProducto(id, b) {
        const d = this._datosProducto(b);
        try {
            const r = (await db.query(`UPDATE comedor_productos SET nombre=$1, unidad=$2, categoria=$3, minimo=$4, activo=$5 WHERE id=$6 RETURNING *`,
                [d.nombre, d.unidad, d.categoria, d.minimo, d.activo, id])).rows[0];
            if (!r) throw new ErrorComedor(404, 'Producto no encontrado');
            return r;
        } catch (e) {
            if (e.code === '23505') throw new ErrorComedor(409, `Ya existe el producto "${d.nombre}"`);
            throw e;
        }
    }

    static async _saldo(productoId, conexion = db) {
        return n3((await conexion.query(
            `SELECT COALESCE(SUM(CASE tipo WHEN 'salida' THEN -cantidad ELSE cantidad END), 0) AS s FROM comedor_movimientos WHERE producto_id = $1 AND NOT anulado`,
            [productoId])).rows[0].s);
    }

    /**
     * Una compra o una salida a la cocina con varias líneas.
     * tipo: 'ingreso' | 'salida'. Líneas: { producto_id | producto_nombre (+unidad, categoria si es nuevo), cantidad, precio_unitario }
     * En una compra, un producto que no existe se crea al vuelo.
     */
    static async registrar(tipo, b, usuario) {
        if (!['ingreso', 'salida'].includes(tipo)) throw new ErrorComedor(400, 'Tipo no válido');
        const fecha = fechaValida(b.fecha);
        if (!fecha) throw new ErrorComedor(400, 'Indique la fecha');
        if (fecha > hoyBolivia()) throw new ErrorComedor(400, 'La fecha no puede ser futura');
        const lineas = (Array.isArray(b.lineas) ? b.lineas : []).filter(l => l && (l.producto_id || texto(l.producto_nombre)) && numero(l.cantidad));
        if (!lineas.length) throw new ErrorComedor(400, tipo === 'ingreso' ? 'Agregue al menos un producto comprado' : 'Agregue al menos un producto que salió a la cocina');
        if (tipo === 'ingreso' && !texto(b.proveedor)) throw new ErrorComedor(400, 'Indique dónde se compró (proveedor)');

        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            await client.query(`SELECT pg_advisory_xact_lock(hashtext('comedor:viveres'))`);
            const registro = `${tipo === 'ingreso' ? 'COMPRA' : 'SALIDA'}-${(await client.query(`SELECT nextval('comedor_registro_seq') AS n`)).rows[0].n}`;
            const usados = new Map();   // producto → cantidad que sale en esta misma salida
            for (const l of lineas) {
                const cantidad = numero(l.cantidad);
                if (!(cantidad > 0)) throw new ErrorComedor(400, 'Las cantidades deben ser mayores a cero');
                let prod = l.producto_id ? (await client.query(`SELECT * FROM comedor_productos WHERE id = $1`, [parseInt(l.producto_id, 10)])).rows[0] : null;
                if (!prod && texto(l.producto_nombre)) {
                    prod = (await client.query(`SELECT * FROM comedor_productos WHERE upper(nombre) = upper($1)`, [texto(l.producto_nombre, 120)])).rows[0];
                    if (!prod) {
                        if (tipo === 'salida') throw new ErrorComedor(400, `"${l.producto_nombre}" no está en los víveres: regístrelo primero con una compra`);
                        prod = await this.crearProducto({ nombre: l.producto_nombre, unidad: l.unidad, categoria: l.categoria }, client);
                    }
                }
                if (!prod) throw new ErrorComedor(400, 'Producto no encontrado');
                const precio = numero(l.precio_unitario);
                if (tipo === 'ingreso' && precio != null && precio < 0) throw new ErrorComedor(400, 'El precio no puede ser negativo');
                if (tipo === 'salida') {
                    const total = n3((usados.get(prod.id) || 0) + cantidad);
                    const saldo = await this._saldo(prod.id, client);
                    if (total > saldo + 0.0005) throw new ErrorComedor(409, `De ${prod.nombre} hay ${saldo} ${prod.unidad}: no alcanza para ${total}. Si se compró, registre primero la compra.`);
                    usados.set(prod.id, total);
                }
                await client.query(
                    `INSERT INTO comedor_movimientos (registro, producto_id, tipo, fecha, cantidad, precio_unitario, proveedor, factura, observaciones, creado_por)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
                    [registro, prod.id, tipo, fecha, cantidad, tipo === 'ingreso' ? precio : null,
                     tipo === 'ingreso' ? texto(b.proveedor) : null, tipo === 'ingreso' ? texto(b.factura, 60) : null, texto(b.observaciones, 1000), usuario]);
            }
            await client.query('COMMIT');
            return { registro, lineas: lineas.length };
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
    }

    /**
     * Edita una línea ya registrada de una compra (ingreso). Solo admin la ve/usa.
     * No se puede editar si está anulada, ni convertirla en otro tipo.
     */
    static async editarMovimiento(id, b, usuario) {
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            await client.query(`SELECT pg_advisory_xact_lock(hashtext('comedor:viveres'))`);
            const m = (await client.query(`SELECT m.*, p.nombre, p.unidad FROM comedor_movimientos m JOIN comedor_productos p ON p.id = m.producto_id WHERE m.id = $1`, [id])).rows[0];
            if (!m) throw new ErrorComedor(404, 'Movimiento no encontrado');
            if (m.tipo !== 'ingreso') throw new ErrorComedor(400, 'Solo se puede editar una compra');
            if (m.anulado) throw new ErrorComedor(409, 'Está anulado: no se puede editar');
            const fecha = fechaValida(b.fecha) || m.fecha.toISOString().slice(0, 10);
            if (fecha > hoyBolivia()) throw new ErrorComedor(400, 'La fecha no puede ser futura');
            const cantidad = numero(b.cantidad);
            if (!(cantidad > 0)) throw new ErrorComedor(400, 'La cantidad debe ser mayor a cero');
            const precio = numero(b.precio_unitario);
            if (precio != null && precio < 0) throw new ErrorComedor(400, 'El precio no puede ser negativo');
            const proveedor = texto(b.proveedor);
            if (!proveedor) throw new ErrorComedor(400, 'Indique dónde se compró (proveedor)');
            const saldo = await this._saldo(m.producto_id, client);
            const saldoSinEsta = n3(saldo - Number(m.cantidad));
            if (n3(saldoSinEsta + cantidad) < -0.0005) {
                throw new ErrorComedor(409, `No se puede bajar a ${cantidad}: de ${m.nombre} ya se usó más de lo que quedaría (actualmente hay ${n3(saldo)} ${m.unidad}).`);
            }
            const r = (await client.query(
                `UPDATE comedor_movimientos SET fecha=$1, cantidad=$2, precio_unitario=$3, proveedor=$4, factura=$5, observaciones=$6, editado_por=$7, editado_en=now()
                  WHERE id=$8 RETURNING *`,
                [fecha, cantidad, precio, proveedor, texto(b.factura, 60), texto(b.observaciones, 1000), usuario, id])).rows[0];
            await client.query('COMMIT');
            return r;
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
    }

    /** Ajuste por conteo: se escribe lo que hay y se registra la diferencia */
    static async ajustar(b, usuario) {
        const fecha = fechaValida(b.fecha) || hoyBolivia();
        const prod = (await db.query(`SELECT * FROM comedor_productos WHERE id = $1`, [parseInt(b.producto_id, 10)])).rows[0];
        if (!prod) throw new ErrorComedor(404, 'Producto no encontrado');
        const contado = numero(b.contado);
        if (contado === null || contado < 0) throw new ErrorComedor(400, 'Indique cuánto se contó');
        if (!texto(b.observaciones)) throw new ErrorComedor(400, 'Explique el ajuste (por qué hay diferencia)');
        const saldo = await this._saldo(prod.id);
        const dif = n3(contado - saldo);
        if (!dif) throw new ErrorComedor(400, 'Lo contado es igual al saldo del sistema: no hay nada que ajustar');
        const n = (await db.query(`SELECT nextval('comedor_registro_seq') AS n`)).rows[0].n;
        await db.query(
            `INSERT INTO comedor_movimientos (registro, producto_id, tipo, fecha, cantidad, observaciones, creado_por) VALUES ($1,$2,'ajuste',$3,$4,$5,$6)`,
            [`AJUSTE-${n}`, prod.id, fecha, dif, `Conteo: ${contado} ${prod.unidad} (sistema: ${saldo}). ${texto(b.observaciones, 900)}`, usuario]);
        return { saldo: contado };
    }

    static async anular(id, motivo, usuario) {
        if (!texto(motivo)) throw new ErrorComedor(400, 'Escriba el motivo de la anulación');
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            await client.query(`SELECT pg_advisory_xact_lock(hashtext('comedor:viveres'))`);
            const m = (await client.query(`SELECT m.*, p.nombre, p.unidad FROM comedor_movimientos m JOIN comedor_productos p ON p.id = m.producto_id WHERE m.id = $1`, [id])).rows[0];
            if (!m) throw new ErrorComedor(404, 'Movimiento no encontrado');
            if (m.anulado) throw new ErrorComedor(409, 'Ya estaba anulado');
            const efecto = m.tipo === 'salida' ? Number(m.cantidad) : -Number(m.cantidad);
            const saldo = await this._saldo(m.producto_id, client);
            if (saldo + efecto < -0.0005) throw new ErrorComedor(409, `No se puede anular: de ${m.nombre} quedaría ${n3(saldo + efecto)} ${m.unidad}. Eso ya salió a la cocina.`);
            await client.query(`UPDATE comedor_movimientos SET anulado = TRUE, motivo_anulacion = $1, anulado_por = $2, anulado_en = now() WHERE id = $3`,
                [texto(motivo, 1000), usuario, id]);
            await client.query('COMMIT');
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
    }

    // ── Reporte del periodo (para el PDF y el Excel) ────────────────────────
    /**
     * f: { desde, hasta, tipo: todos|interno|externo|visita, empresa }
     * Costo por ración = víveres que salieron a la cocina en el periodo (valorizados al
     * costo promedio de compra de cada producto) ÷ todas las raciones del periodo.
     */
    static async reporte(f = {}) {
        const hoy = hoyBolivia();
        const desde = fechaValida(f.desde) || `${hoy.slice(0, 7)}-01`;
        const hasta = fechaValida(f.hasta) || hoy;
        if (hasta < desde) throw new ErrorComedor(400, 'La fecha "hasta" es anterior a "desde"');
        if ((Date.parse(hasta) - Date.parse(desde)) / 86400000 > 731) throw new ErrorComedor(400, 'El periodo puede ser de hasta 2 años');
        const tipo = TIPOS[f.tipo] ? f.tipo : null;
        const empresa = texto(f.empresa);

        const todas = (await db.query(
            `SELECT r.*, to_char(r.fecha, 'YYYY-MM-DD') AS fecha, c.nombre, c.es_grupo, c.cargo
               FROM comedor_raciones r JOIN comedor_comensales c ON c.id = r.comensal_id
              WHERE r.fecha BETWEEN $1 AND $2 ORDER BY r.fecha, c.nombre`, [desde, hasta])).rows;
        const raciones = todas.filter(r => (!tipo || r.tipo === tipo) && (!empresa || String(r.empresa || '').toLowerCase().includes(empresa.toLowerCase())));
        const totalTodas = todas.reduce((s, r) => s + r.cantidad, 0);

        // Víveres del periodo, valorizados al costo promedio de compra
        const costos = new Map((await db.query(
            `SELECT producto_id, SUM(cantidad * precio_unitario) / NULLIF(SUM(cantidad), 0) AS c FROM comedor_movimientos
              WHERE tipo = 'ingreso' AND NOT anulado AND precio_unitario IS NOT NULL AND fecha <= $1 GROUP BY 1`, [hasta])).rows.map(r => [r.producto_id, Number(r.c)]));
        const movs = (await db.query(
            `SELECT m.*, to_char(m.fecha, 'YYYY-MM-DD') AS fecha, p.nombre AS producto, p.unidad, p.categoria
               FROM comedor_movimientos m JOIN comedor_productos p ON p.id = m.producto_id
              WHERE NOT m.anulado AND m.fecha BETWEEN $1 AND $2 ORDER BY m.fecha, m.registro, m.id`, [desde, hasta])).rows
            .map(m => ({ ...m, cantidad: n3(m.cantidad), precio_unitario: m.precio_unitario == null ? null : Number(m.precio_unitario) }));
        const consumo = new Map();
        let gastoCocina = 0, sinPrecio = 0;
        for (const m of movs.filter(x => x.tipo === 'salida')) {
            const c = costos.get(m.producto_id);
            if (c == null) sinPrecio++;
            const valor = c == null ? 0 : m.cantidad * c;
            gastoCocina += valor;
            if (!consumo.has(m.producto_id)) consumo.set(m.producto_id, { producto: m.producto, unidad: m.unidad, categoria: m.categoria, cantidad: 0, costo_promedio: c == null ? null : n2(c), valor: 0 });
            const x = consumo.get(m.producto_id);
            x.cantidad = n3(x.cantidad + m.cantidad); x.valor = n2(x.valor + valor);
        }
        const compras = movs.filter(x => x.tipo === 'ingreso');
        const porProveedor = new Map();
        for (const m of compras) {
            const k = (m.proveedor || 'Sin indicar').toUpperCase();
            if (!porProveedor.has(k)) porProveedor.set(k, { proveedor: m.proveedor || 'Sin indicar', compras: new Set(), monto: 0, facturas: new Set() });
            const p = porProveedor.get(k);
            p.compras.add(m.registro); p.monto = n2(p.monto + (m.precio_unitario || 0) * m.cantidad);
            if (m.factura) p.facturas.add(m.factura);
        }
        const costoRacion = totalTodas ? n2(gastoCocina / totalTodas) : null;

        // Raciones por día, por comensal y por empresa externa
        const porDia = new Map();
        for (const r of raciones) {
            if (!porDia.has(r.fecha)) porDia.set(r.fecha, { fecha: r.fecha, desayuno: 0, almuerzo: 0, cena: 0, interno: 0, externo: 0, visita: 0, total: 0 });
            const d = porDia.get(r.fecha);
            d[r.comida] += r.cantidad; d[r.tipo] += r.cantidad; d.total += r.cantidad;
        }
        const porComensal = new Map();
        for (const r of raciones) {
            if (!porComensal.has(r.comensal_id)) porComensal.set(r.comensal_id, { nombre: r.nombre, tipo: r.tipo, empresa: r.empresa, es_grupo: r.es_grupo, desayuno: 0, almuerzo: 0, cena: 0, total: 0, dias: new Set() });
            const c = porComensal.get(r.comensal_id);
            c[r.comida] += r.cantidad; c.total += r.cantidad; c.dias.add(r.fecha);
        }
        const porEmpresa = new Map();
        for (const r of raciones.filter(x => x.tipo === 'externo')) {
            const k = (r.empresa || 'Sin empresa').toUpperCase();
            if (!porEmpresa.has(k)) porEmpresa.set(k, { empresa: r.empresa || 'Sin empresa', desayuno: 0, almuerzo: 0, cena: 0, total: 0, comensales: new Set() });
            const e = porEmpresa.get(k);
            e[r.comida] += r.cantidad; e.total += r.cantidad; e.comensales.add(r.nombre);
        }
        const suma = (k, lista = raciones) => lista.filter(r => r.comida === k || r.tipo === k).reduce((s, r) => s + r.cantidad, 0);
        const total = raciones.reduce((s, r) => s + r.cantidad, 0);
        const dias = porDia.size;

        return {
            desde, hasta, tipo, empresa,
            filtros: [tipo ? `Solo ${TIPOS[tipo].toLowerCase()}s` : 'Internos, externos y visitas', empresa ? `Empresa: ${empresa}` : null].filter(Boolean),
            totales: {
                raciones: total, desayuno: suma('desayuno'), almuerzo: suma('almuerzo'), cena: suma('cena'),
                interno: suma('interno'), externo: suma('externo'), visita: suma('visita'),
                dias, promedio_dia: dias ? n2(total / dias) : null,
                raciones_todas: totalTodas, gasto_cocina: n2(gastoCocina), costo_racion: costoRacion,
                compras: n2(compras.reduce((s, m) => s + (m.precio_unitario || 0) * m.cantidad, 0)), salidas_sin_precio: sinPrecio,
                a_cobrar: costoRacion == null ? null : n2(suma('externo') * costoRacion)
            },
            por_dia: [...porDia.values()],
            por_comensal: [...porComensal.values()].map(c => ({ ...c, dias: c.dias.size })).sort((a, b) => a.tipo.localeCompare(b.tipo) || b.total - a.total),
            por_empresa: [...porEmpresa.values()].map(e => ({ ...e, comensales: [...e.comensales], monto: costoRacion == null ? null : n2(e.total * costoRacion) })).sort((a, b) => b.total - a.total),
            visitas: raciones.filter(r => r.tipo === 'visita'),
            consumo: [...consumo.values()].sort((a, b) => b.valor - a.valor),
            por_proveedor: [...porProveedor.values()].map(p => ({ ...p, compras: p.compras.size, facturas: [...p.facturas] })).sort((a, b) => b.monto - a.monto),
            compras
        };
    }

    static async excel(f = {}, usuario = '') {
        const r = await this.reporte(f);
        const libro = XLSX.utils.book_new();
        const fmt = (d) => (d ? d.split('-').reverse().join('/') : '');
        const hoja = (nombre, filas, anchos) => {
            const h = XLSX.utils.json_to_sheet(filas.length ? filas : [{ 'Sin datos': 'No hay datos con estos filtros' }]);
            if (anchos) h['!cols'] = anchos.map(w => ({ wch: w }));
            XLSX.utils.book_append_sheet(libro, h, nombre);
        };
        const t = r.totales;
        hoja('Resumen', [
            ['Periodo', `${fmt(r.desde)} al ${fmt(r.hasta)}`], ['Filtros', r.filtros.join(' · ')],
            ['Raciones', t.raciones], ['Desayunos', t.desayuno], ['Almuerzos', t.almuerzo], ['Cenas', t.cena],
            ['Raciones de internos', t.interno], ['Raciones de externos', t.externo], ['Raciones de visitas', t.visita],
            ['Días con raciones', t.dias], ['Promedio por día', t.promedio_dia],
            ['Víveres que salieron a la cocina (Bs)', t.gasto_cocina], ['Compras de víveres (Bs)', t.compras],
            ['Costo por ración (Bs)', t.costo_racion], ['A cobrar a empresas externas (Bs)', t.a_cobrar],
            ['Generado', `${new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}${usuario ? ' por ' + usuario : ''}`]
        ].map(([Concepto, Valor]) => ({ Concepto, Valor })), [40, 40]);
        hoja('Por día', r.por_dia.map(d => ({ 'Fecha': fmt(d.fecha), 'Desayuno': d.desayuno, 'Almuerzo': d.almuerzo, 'Cena': d.cena, 'Internos': d.interno, 'Externos': d.externo, 'Visitas': d.visita, 'Total': d.total })),
            [12, 10, 10, 8, 10, 10, 9, 8]);
        hoja('Por comensal', r.por_comensal.map(c => ({ 'Comensal': c.nombre, 'Grupo': c.es_grupo ? 'Sí' : '', 'Tipo': TIPOS[c.tipo], 'Empresa / de dónde': c.empresa, 'Días': c.dias,
            'Desayunos': c.desayuno, 'Almuerzos': c.almuerzo, 'Cenas': c.cena, 'Total raciones': c.total })), [30, 7, 9, 26, 6, 10, 10, 7, 13]);
        hoja('Externos a cobrar', r.por_empresa.map(e => ({ 'Empresa': e.empresa, 'Desayunos': e.desayuno, 'Almuerzos': e.almuerzo, 'Cenas': e.cena, 'Total raciones': e.total,
            'Costo por ración (Bs)': t.costo_racion, 'Monto (Bs)': e.monto, 'Comensales': e.comensales.join(', ') })), [28, 10, 10, 7, 13, 18, 12, 50]);
        hoja('Visitas', r.visitas.map(v => ({ 'Fecha': fmt(v.fecha), 'Comida': NOMBRE_COMIDA[v.comida], 'Visita': v.nombre, 'De dónde': v.empresa, 'Motivo': v.cargo, 'Raciones': v.cantidad })),
            [12, 10, 28, 24, 30, 9]);
        hoja('Consumo de víveres', r.consumo.map(c => ({ 'Producto': c.producto, 'Categoría': c.categoria, 'Cantidad': c.cantidad, 'Unidad': c.unidad, 'Costo promedio (Bs)': c.costo_promedio, 'Valor (Bs)': c.valor })),
            [28, 14, 10, 9, 18, 12]);
        hoja('Compras', r.compras.map(m => ({ 'Fecha': fmt(m.fecha), 'Compra': m.registro, 'Proveedor': m.proveedor, 'Factura': m.factura, 'Producto': m.producto, 'Cantidad': m.cantidad,
            'Unidad': m.unidad, 'Precio (Bs)': m.precio_unitario, 'Subtotal (Bs)': m.precio_unitario == null ? null : n2(m.precio_unitario * m.cantidad) })), [12, 12, 24, 12, 26, 10, 9, 11, 13]);
        return { buffer: XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }), nombre: `reporte_comedor_${r.desde}_al_${r.hasta}.xlsx` };
    }
}

ComedorService.ErrorComedor = ErrorComedor;
ComedorService.TIPOS = TIPOS;
ComedorService.NOMBRE_COMIDA = NOMBRE_COMIDA;
module.exports = ComedorService;

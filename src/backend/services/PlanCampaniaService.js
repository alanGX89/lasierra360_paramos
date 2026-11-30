/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PLANIFICACIÓN — Programa Maestro de Campaña (RV.FPRO.01.1) · RV.PPRO.01
 * ═══════════════════════════════════════════════════════════════════════════════
 * Las 5 pestañas del Programa Maestro:
 *   1. Plan de siembra          lote, ha, cultivo, variedad, preparación, fecha, densidad,
 *                               rendimiento meta → producción esperada
 *   2. Preparación del suelo    labor, HP, ha/día, diésel L/ha, fechas
 *   3. Recursos                 personal
 *   4. Insumos y costos         paquete tecnológico por ha (etapa, DDS, insumo o labor,
 *                               precio, dosis, %) → necesidad de insumos contra el stock,
 *                               costo por ha y presupuesto
 *   5. Maquinaria               equipos asignados
 * Es una proyección: se ajusta mientras está en borrador; al aprobarla el gerente se
 * guarda la línea base para comparar plan contra real al final.
 * Tablas de la migración 038.
 */
'use strict';

const db = require('../config/database');
const { ErrorProduccion, texto, numero, entero, fechaValida, sumarDias, n2 } = require('./ProduccionComun');

const CLASES = { I: 'Insumo', L: 'Labor', C: 'Cosecha' };

/**
 * Paquete de ejemplo de la pestaña "Ejemplo Pestaña 4" del RV.FPRO.01.1 (soya, 1.400 ha).
 * [etapa, dds, clase, descripción, tipo, casa comercial, unidad, precio, dosis/ha, %]
 * En el Excel solo tienen precio la semilla y las labores; los demás quedan para completar.
 */
const EJEMPLO_SOYA = [
    ['Siembra', 0, 'I', 'Soya', 'Semilla', 'Guineal', 'kg', 1, 50, 100],
    ['Siembra', 0, 'I', 'Pyraclostrobin 25% + Metil Tiofanato 22,5% + Metalaxil 87,7', 'Fungicida', null, 'L', null, 0.125, 100],
    ['Siembra', 0, 'I', 'Fipronil 25%', 'Insecticida', null, 'L', null, 0.075, 100],
    ['Siembra', 0, 'I', 'Thiodicarb', 'Insecticida', null, 'L', null, 0.15, 100],
    ['Siembra', 0, 'I', 'Co 1,5 + Mo 15 + AH 15', 'Fertilizante', null, 'kg', null, 0.1, 100],
    ['Siembra', 0, 'I', 'Bradyrhizobium 5x10', 'Inoculante', null, 'L', null, 0.1, 100],
    ['Siembra', 0, 'I', 'Bradyrhizobium 5x10 (coinoculación)', 'Coinoculación', null, 'L', null, 1, 100],
    ['Siembra', 0, 'I', 'Azospirillum brasilense', 'Coinoculación', null, 'L', null, 1, 100],
    ['Siembra', 0, 'L', 'Siembra directa soya', 'Siembra', 'MOFT', 'ha', 32, 1, 100],
    ['Secuencial', 1, 'I', 'Flumioxazin 96%', 'Herbicida', null, 'L', null, 0.08, 100],
    ['Secuencial', 1, 'I', 'S-Metolaclor 96%', 'Herbicida', null, 'L', null, 1.5, 60],
    ['Secuencial', 1, 'I', 'Paraquat 27,6%', 'Herbicida', null, 'L', null, 2, 50],
    ['Secuencial', 1, 'I', 'Glufosinato de amonio', 'Herbicida', null, 'L', null, 2, 50],
    ['Secuencial', 1, 'I', 'Clorpirifos 48%', 'Insecticida', null, 'L', null, 0.8, 100],
    ['Secuencial', 1, 'I', 'Star Herb', 'Coadyuvante', null, 'L', null, 0.025, 100],
    ['Secuencial', 1, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Secuencial', 1, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Aplicación 1', 10, 'I', 'Lambdacihalotrina 20%', 'Insecticida', null, 'L', null, 0.1, 100],
    ['Aplicación 1', 10, 'I', 'StarSol', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Aplicación 1', 10, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Aplicación 1', 10, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Aplicación 2', 20, 'I', 'Betaciflutrina 20%', 'Insecticida', null, 'L', null, 0.1, 100],
    ['Aplicación 2', 20, 'I', 'Glifosato sal potásica 62%', 'Herbicida', null, 'L', null, 2, 100],
    ['Aplicación 2', 20, 'I', 'Cletodim 24%', 'Herbicida', null, 'L', null, 0.7, 100],
    ['Aplicación 2', 20, 'I', 'N 12% + Aminoácidos 80%', 'Fertilizante', null, 'kg', null, 0.1, 100],
    ['Aplicación 2', 20, 'I', 'N13 + P12 + K5 + 20', 'Fertilizante', null, 'kg', null, 0.5, 100],
    ['Aplicación 2', 20, 'I', 'StarSol', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Aplicación 2', 20, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Aplicación 2', 20, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Aplicación 3', 35, 'I', 'Mancozeb 80%', 'Fungicida', null, 'L', null, 1.5, 100],
    ['Aplicación 3', 35, 'I', 'Picoxistrobina 25%', 'Fungicida', null, 'L', null, 0.25, 100],
    ['Aplicación 3', 35, 'I', 'Difenoconazol 5%', 'Fungicida', null, 'L', null, 0.2, 100],
    ['Aplicación 3', 35, 'I', 'Abamectina 3,6%', 'Insecticida', null, 'L', null, 0.4, 100],
    ['Aplicación 3', 35, 'I', 'StarSol', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Aplicación 3', 35, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Aplicación 3', 35, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Aplicación 4', 55, 'I', 'Metomil 90%', 'Insecticida', null, 'kg', null, 0.3, 100],
    ['Aplicación 4', 55, 'I', 'Triflumurón 48%', 'Insecticida', null, 'L', null, 0.1, 100],
    ['Aplicación 4', 55, 'I', 'Protioconazol 15% + Trifloxistrobina 17,5% + Bixafen 12,5%', 'Fungicida', null, 'L', null, 0.5, 100],
    ['Aplicación 4', 55, 'I', 'Mancozeb 80%', 'Fungicida', null, 'L', null, 1.5, 100],
    ['Aplicación 4', 55, 'I', 'Oberon', 'Insecticida', null, 'L', null, 0.8, 100],
    ['Aplicación 4', 55, 'I', 'N13 + P12 + K5 + 20', 'Fertilizante', null, 'L', null, 0.5, 100],
    ['Aplicación 4', 55, 'I', 'StarSol', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Aplicación 4', 55, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Aplicación 4', 55, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Aplicación 5', 70, 'I', 'Benzoato de emamectina 20%', 'Insecticida', null, 'L', null, 0.06, 100],
    ['Aplicación 5', 70, 'I', 'Clorantraniliprol 20%', 'Insecticida', null, 'L', null, 0.06, 100],
    ['Aplicación 5', 70, 'I', 'Epoxiconazol 50 + Piraclostrobina 81 + Fluxapiroxad 50', 'Fungicida', null, 'L', null, 0.3, 100],
    ['Aplicación 5', 70, 'I', 'Clorotalonil 72%', 'Fungicida', null, 'L', null, 1.5, 100],
    ['Aplicación 5', 70, 'I', 'Abamectina 3,6%', 'Insecticida', null, 'L', null, 0.17, 100],
    ['Aplicación 5', 70, 'I', 'Propargite 73%', 'Insecticida', null, 'L', null, 0.5, 100],
    ['Aplicación 5', 70, 'I', 'N23 + P2,5', 'Fertilizante', null, 'L', null, 1, 100],
    ['Aplicación 5', 70, 'I', 'Tiametoxam 30% + Bifentrina 20%', 'Insecticida', null, 'L', null, 0.25, 100],
    ['Aplicación 5', 70, 'I', 'StarSol', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Aplicación 5', 70, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Aplicación 5', 70, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Aplicación 6', 85, 'I', 'Picoxistrobina 9% + Ciproconazol 4%', 'Fungicida', null, 'L', null, 1, 100],
    ['Aplicación 6', 85, 'I', 'Propargite 72%', 'Insecticida', null, 'L', null, 0.4, 100],
    ['Aplicación 6', 85, 'I', 'Bifentrina 10%', 'Insecticida', null, 'L', null, 0.25, 100],
    ['Aplicación 6', 85, 'I', 'Dinotefuran 70%', 'Insecticida', null, 'L', null, 0.1, 100],
    ['Aplicación 6', 85, 'I', 'StarSol', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Aplicación 6', 85, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Aplicación 6', 85, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Aplicación 7', 90, 'I', 'Tiametoxam 60%', 'Insecticida', null, 'L', null, 0.2, 100],
    ['Aplicación 7', 90, 'I', 'StarSol', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Aplicación 7', 90, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Aplicación 7', 90, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', 7, 1, 100],
    ['Desecación', null, 'I', 'Paraquat 27,6%', 'Herbicida', null, 'L', null, 2, 100],
    ['Desecación', null, 'I', 'Star Herb', 'Coadyuvante', null, 'L', null, 0.02, 100],
    ['Desecación', null, 'I', 'Rizospray Extremo', 'Coadyuvante', null, 'L', null, 0.033, 100],
    ['Desecación', null, 'L', 'MOFT', 'MOFT', 'MOFT', 'ha', null, 1, 100],
    ['Cosecha', 125, 'C', 'Cosecha', 'Cosecha', null, 'ha', 50, 1, 100]
];

/** Costo por ha de un ítem: precio × dosis × % (en la moneda del paquete) */
const costoItem = (it) => n2(Number(it.precio || 0) * Number(it.dosis || 0) * Number(it.porcentaje ?? 100) / 100);

class PlanCampaniaService {
    // ── Paquetes tecnológicos ────────────────────────────────────────────────
    static async paquetes() {
        return (await db.query(`
            SELECT p.*, (SELECT count(*)::int FROM paquete_items i WHERE i.paquete_id = p.id) AS items,
                   (SELECT coalesce(sum(coalesce(i.precio, 0) * coalesce(i.dosis, 0) * i.porcentaje / 100), 0) FROM paquete_items i WHERE i.paquete_id = p.id AND i.clase <> 'C') AS costo_ha,
                   (SELECT coalesce(sum(coalesce(i.precio, 0) * coalesce(i.dosis, 0) * i.porcentaje / 100), 0) FROM paquete_items i WHERE i.paquete_id = p.id AND i.clase = 'C') AS cosecha_ha,
                   (SELECT count(*)::int FROM paquete_items i WHERE i.paquete_id = p.id AND i.clase = 'I' AND i.precio IS NULL) AS sin_precio,
                   (SELECT count(*)::int FROM plan_lotes pl WHERE pl.paquete_id = p.id) AS usado_en
              FROM paquetes_tecnologicos p ORDER BY p.activo DESC, p.cultivo, p.nombre`)).rows;
    }

    static async paquete(id) {
        const p = (await db.query('SELECT * FROM paquetes_tecnologicos WHERE id = $1', [id])).rows[0];
        if (!p) throw new ErrorProduccion(404, 'Paquete no encontrado');
        const items = (await db.query(`
            SELECT i.*, pr.nombre AS producto_nombre, pr.stock_actual, pr.unidad::text AS producto_unidad
              FROM paquete_items i LEFT JOIN productos pr ON pr.id = i.producto_id
             WHERE i.paquete_id = $1 ORDER BY i.orden, i.id`, [id])).rows.map(i => ({ ...i, costo_ha: costoItem(i) }));
        const sum = (f) => n2(items.filter(f).reduce((t, i) => t + i.costo_ha, 0));
        return { ...p, items, totales: { insumos: sum(i => i.clase === 'I'), labores: sum(i => i.clase === 'L'), cosecha: sum(i => i.clase === 'C'), total: sum(() => true) } };
    }

    static _items(lista) {
        if (!Array.isArray(lista)) return [];
        return lista.map((it, i) => {
            const clase = ['I', 'L', 'C'].includes(it.clase) ? it.clase : 'I';
            const d = {
                orden: i + 1, etapa: texto(it.etapa, 60), dds: entero(it.dds), clase, descripcion: texto(it.descripcion, 200),
                tipo: texto(it.tipo, 60), casa_comercial: texto(it.casa_comercial, 100), producto_id: entero(it.producto_id),
                unidad: texto(it.unidad, 20), precio: numero(it.precio), dosis: numero(it.dosis), porcentaje: numero(it.porcentaje) ?? 100
            };
            if (!d.etapa || !d.descripcion) throw new ErrorProduccion(400, `Fila ${i + 1}: falta la etapa o la descripción`);
            if (d.porcentaje < 0 || d.porcentaje > 100) throw new ErrorProduccion(400, `Fila ${i + 1}: el porcentaje va de 0 a 100`);
            if ((d.precio !== null && d.precio < 0) || (d.dosis !== null && d.dosis < 0)) throw new ErrorProduccion(400, `Fila ${i + 1}: precio y dosis no pueden ser negativos`);
            if (d.dds !== null && (d.dds < -60 || d.dds > 400)) throw new ErrorProduccion(400, `Fila ${i + 1}: los DDS no son válidos`);
            return d;
        });
    }

    static async guardarPaquete(id, b, quien) {
        const nombre = texto(b.nombre, 120), cultivo = texto(b.cultivo, 50);
        if (!nombre || !cultivo) throw new ErrorProduccion(400, 'Indique el nombre y el cultivo del paquete');
        const moneda = b.moneda === 'BOB' ? 'BOB' : 'USD';
        const items = this._items(b.items);
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            if (id) {
                const r = await client.query(`UPDATE paquetes_tecnologicos SET nombre=$1, cultivo=$2, moneda=$3, descripcion=$4, activo=$5, updated_at=NOW() WHERE id=$6 RETURNING id`,
                    [nombre, cultivo, moneda, texto(b.descripcion, 500), b.activo === undefined ? true : !(b.activo === false || b.activo === 'false'), id]);
                if (!r.rows.length) throw new ErrorProduccion(404, 'Paquete no encontrado');
                await client.query('DELETE FROM paquete_items WHERE paquete_id = $1', [id]);
            } else {
                id = (await client.query(`INSERT INTO paquetes_tecnologicos (nombre, cultivo, moneda, descripcion, creado_por) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
                    [nombre, cultivo, moneda, texto(b.descripcion, 500), quien])).rows[0].id;
            }
            for (const it of items) {
                await client.query(`INSERT INTO paquete_items (paquete_id, orden, etapa, dds, clase, descripcion, tipo, casa_comercial, producto_id, unidad, precio, dosis, porcentaje)
                                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
                    [id, it.orden, it.etapa, it.dds, it.clase, it.descripcion, it.tipo, it.casa_comercial, it.producto_id, it.unidad, it.precio, it.dosis, it.porcentaje]);
            }
            await client.query('COMMIT');
        } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
        return this.paquete(id);
    }

    /** Crea el paquete de soya del ejemplo del Programa Maestro; enlaza los insumos que ya están en el catálogo */
    static async crearEjemplo(quien) {
        const productos = (await db.query('SELECT id, nombre, ingrediente_activo FROM productos WHERE activo')).rows;
        const norm = (s) => String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '');
        const buscar = (desc) => { const d = norm(desc); return (productos.find(p => norm(p.nombre) === d) || {}).id || null; };
        const items = EJEMPLO_SOYA.map(([etapa, dds, clase, descripcion, tipo, casa, unidad, precio, dosis, porcentaje]) =>
            ({ etapa, dds, clase, descripcion, tipo, casa_comercial: casa, unidad, precio, dosis, porcentaje, producto_id: clase === 'I' ? buscar(descripcion) : null }));
        return this.guardarPaquete(null, {
            nombre: 'Soya — ejemplo del Programa Maestro', cultivo: 'Soya', moneda: 'USD',
            descripcion: 'Copiado de la pestaña de ejemplo del RV.FPRO.01.1. Completar el precio de los insumos y revisar la moneda.', items
        }, quien);
    }

    // ── Plan de la campaña ───────────────────────────────────────────────────
    static async crearPlan(campaniaId, quien) {
        const c = (await db.query('SELECT id FROM campanias WHERE id = $1', [campaniaId])).rows[0];
        if (!c) throw new ErrorProduccion(404, 'Campaña no encontrada');
        try {
            await db.query('INSERT INTO planes_campania (campania_id, creado_por) VALUES ($1, $2)', [campaniaId, quien]);
        } catch (e) {
            if (e.code !== '23505') throw e;   // ya existía: se devuelve el mismo
        }
        return this.plan(campaniaId);
    }

    static async _planEditable(planId) {
        const p = (await db.query('SELECT * FROM planes_campania WHERE id = $1', [planId])).rows[0];
        if (!p) throw new ErrorProduccion(404, 'Plan no encontrado');
        if (p.estado === 'aprobado') throw new ErrorProduccion(400, 'El plan está aprobado. Para cambiarlo, el gerente debe reabrirlo (la línea base se conserva).');
        return p;
    }

    static async editarPlan(planId, b) {
        await this._planEditable(planId);
        const tc = numero(b.tipo_cambio);
        if (tc !== null && (tc <= 0 || tc > 100)) throw new ErrorProduccion(400, 'El tipo de cambio no es válido');
        const precios = {};
        if (b.precios && typeof b.precios === 'object') {
            for (const [k, v] of Object.entries(b.precios)) { const n = numero(v); if (texto(k, 50) && n !== null && n >= 0) precios[texto(k, 50)] = n; }
        }
        await db.query(`UPDATE planes_campania SET tipo_cambio = coalesce($1, tipo_cambio), precios = $2, observaciones = $3, updated_at = NOW() WHERE id = $4`,
            [tc, JSON.stringify(precios), texto(b.observaciones, 3000), planId]);
        return this._campaniaDePlan(planId);
    }

    static async _campaniaDePlan(planId) {
        const r = (await db.query('SELECT campania_id FROM planes_campania WHERE id = $1', [planId])).rows[0];
        return this.plan(r.campania_id);
    }

    // Pestaña 1: lotes (varios a la vez, con los mismos datos)
    static _datosLote(b) {
        const d = {
            area_ha: numero(b.area_ha), cultivo: texto(b.cultivo, 50), variedad: texto(b.variedad, 100),
            uso: ['grano', 'semilla'].includes(b.uso) ? b.uso : null, sistema_preparacion: texto(b.sistema_preparacion, 80),
            fecha_siembra_est: fechaValida(b.fecha_siembra_est), densidad: texto(b.densidad, 50), rendimiento_meta: numero(b.rendimiento_meta),
            maquinaria: texto(b.maquinaria, 200), paquete_id: entero(b.paquete_id), observaciones: texto(b.observaciones, 500)
        };
        if (!d.cultivo) throw new ErrorProduccion(400, 'Indique el cultivo');
        if (d.rendimiento_meta !== null && (d.rendimiento_meta < 0 || d.rendimiento_meta > 20)) throw new ErrorProduccion(400, 'El rendimiento meta (t/ha) no es válido');
        return d;
    }

    static async agregarLotes(planId, b) {
        await this._planEditable(planId);
        const lotes = (Array.isArray(b.lote_ids) ? b.lote_ids : [b.lote_id]).map(entero).filter(Boolean);
        if (!lotes.length) throw new ErrorProduccion(400, 'Elija al menos un lote');
        const d = this._datosLote(b);
        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            for (const loteId of lotes) {
                const lote = (await client.query('SELECT area_ha FROM lotes_mapa WHERE id = $1 AND activo', [loteId])).rows[0];
                if (!lote) throw new ErrorProduccion(400, 'Uno de los lotes no existe o está dado de baja');
                // Con varios lotes, cada uno con su propia área (salvo que se indique una sola para un lote)
                const area = lotes.length === 1 && d.area_ha ? d.area_ha : Number(lote.area_ha || 0);
                if (!area) throw new ErrorProduccion(400, 'Indique las hectáreas del lote');
                await client.query(
                    `INSERT INTO plan_lotes (plan_id, lote_id, area_ha, cultivo, variedad, uso, sistema_preparacion, fecha_siembra_est, densidad, rendimiento_meta, maquinaria, paquete_id, observaciones)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
                    [planId, loteId, area, d.cultivo, d.variedad, d.uso, d.sistema_preparacion, d.fecha_siembra_est, d.densidad, d.rendimiento_meta, d.maquinaria, d.paquete_id, d.observaciones]);
            }
            await client.query('COMMIT');
        } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
        return this._campaniaDePlan(planId);
    }

    static async _filaDePlan(tabla, id) {
        const r = (await db.query(`SELECT plan_id FROM ${tabla} WHERE id = $1`, [id])).rows[0];
        if (!r) throw new ErrorProduccion(404, 'Registro no encontrado');
        await this._planEditable(r.plan_id);
        return r.plan_id;
    }

    // Etiquetas para el historial — más claras que el nombre de columna crudo
    static _ETIQUETAS_LOTE = {
        area_ha: 'Hectáreas', cultivo: 'Cultivo', variedad: 'Variedad', uso: 'Uso',
        sistema_preparacion: 'Sistema de preparación', fecha_siembra_est: 'Fecha estimada de siembra',
        densidad: 'Densidad', rendimiento_meta: 'Rendimiento meta (t/ha)', maquinaria: 'Maquinaria clave',
        paquete_id: 'Paquete tecnológico', observaciones: 'Observaciones'
    };

    /** Edita un lote del plan. El agro se desfasa: cambian fechas, áreas, etc.
     * Por eso cualquier campo que realmente cambie exige un motivo (para todo,
     * no solo área/fecha) y queda en plan_lotes_historial — para responder después
     * "¿por qué este lote terminó con otra superficie o fecha?". */
    static async editarLote(id, b, quien) {
        const planId = await this._filaDePlan('plan_lotes', id);
        const anterior = (await db.query('SELECT * FROM plan_lotes WHERE id = $1', [id])).rows[0];
        const d = this._datosLote(b);
        if (!d.area_ha || d.area_ha <= 0) throw new ErrorProduccion(400, 'Indique las hectáreas');

        // Postgres devuelve NUMERIC como texto ("18.00") y DATE como objeto Date —
        // comparar con String() crudo marcaría "cambiado" un valor idéntico
        // (ej. "18.00" contra el 18 que manda el formulario) y pediría un motivo
        // de la nada. Se normaliza cada valor antes de comparar.
        const comparable = (v) => {
            if (v === null || v === undefined || v === '') return null;
            if (v instanceof Date) return v.toISOString().slice(0, 10);
            if (typeof v === 'number') return v;
            if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
            return String(v).trim();
        };
        const cambios = Object.keys(d).filter((c) => comparable(anterior[c]) !== comparable(d[c]));
        if (cambios.length) {
            const motivo = texto(b.motivo, 500);
            if (!motivo) throw new ErrorProduccion(400, 'Indique el motivo del cambio');
            const client = await db.getClient();
            try {
                await client.query('BEGIN');
                const cols = Object.keys(d);
                await client.query(`UPDATE plan_lotes SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1}`, [...cols.map(c => d[c]), id]);
                for (const campo of cambios) {
                    await client.query(
                        `INSERT INTO plan_lotes_historial (plan_lote_id, campo, valor_anterior, valor_nuevo, motivo, usuario)
                         VALUES ($1,$2,$3,$4,$5,$6)`,
                        [id, campo, anterior[campo], d[campo], motivo, quien || 'sistema']);
                }
                await client.query('COMMIT');
            } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
        }
        return this._campaniaDePlan(planId);
    }

    /** Historial de cambios de un lote del plan, más reciente primero. */
    static async historialLote(planLoteId) {
        const r = await db.query(
            `SELECT campo, valor_anterior, valor_nuevo, motivo, usuario, created_at
             FROM plan_lotes_historial WHERE plan_lote_id = $1 ORDER BY created_at DESC`,
            [planLoteId]);
        return r.rows.map((f) => ({ ...f, etiqueta: this._ETIQUETAS_LOTE[f.campo] || f.campo }));
    }

    static async quitar(tabla, id) {
        const t = { lote: 'plan_lotes', preparacion: 'plan_preparacion', recurso: 'plan_recursos' }[tabla];
        if (!t) throw new ErrorProduccion(400, 'Registro desconocido');
        const planId = await this._filaDePlan(t, id);
        await db.query(`DELETE FROM ${t} WHERE id = $1`, [id]);
        return this._campaniaDePlan(planId);
    }

    // Pestaña 2: preparación prevista
    static async agregarPreparacion(planId, b) {
        await this._planEditable(planId);
        const labor = texto(b.labor, 80);
        if (!labor) throw new ErrorProduccion(400, 'Indique la labor');
        const lotes = (Array.isArray(b.lote_ids) && b.lote_ids.length ? b.lote_ids : [b.lote_id]).map(entero);
        const fi = fechaValida(b.fecha_inicio), ff = fechaValida(b.fecha_fin);
        if (fi && ff && ff < fi) throw new ErrorProduccion(400, 'La fecha de fin no puede ser antes que la de inicio');
        for (const loteId of lotes) {
            await db.query(`INSERT INTO plan_preparacion (plan_id, lote_id, cultivo, sistema_preparacion, labor, potencia_hp, rendimiento_ha_dia, diesel_l_ha, fecha_inicio, fecha_fin)
                            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
                [planId, loteId || null, texto(b.cultivo, 50), texto(b.sistema_preparacion, 80), labor, numero(b.potencia_hp), numero(b.rendimiento_ha_dia), numero(b.diesel_l_ha), fi, ff]);
        }
        return this._campaniaDePlan(planId);
    }

    // Pestañas 3 y 5: personal y maquinaria
    static async agregarRecurso(planId, b) {
        await this._planEditable(planId);
        const clase = b.clase === 'maquinaria' ? 'maquinaria' : 'personal';
        const nombre = texto(b.nombre, 150);
        if (!nombre) throw new ErrorProduccion(400, clase === 'personal' ? 'Indique el nombre o el puesto' : 'Indique el código o el equipo');
        await db.query(`INSERT INTO plan_recursos (plan_id, clase, nombre, detalle1, detalle2, detalle3, estatus, cantidad) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [planId, clase, nombre, texto(b.detalle1, 150), texto(b.detalle2, 150), texto(b.detalle3, 100), texto(b.estatus, 60), numero(b.cantidad)]);
        return this._campaniaDePlan(planId);
    }

    // ── Aprobación (línea base) ──────────────────────────────────────────────
    static async aprobar(planId, quien) {
        const p = await this._planEditable(planId);
        const plan = await this.plan(p.campania_id);
        if (!plan.lotes.length) throw new ErrorProduccion(400, 'El plan no tiene lotes. Cargue al menos el plan de siembra antes de aprobarlo.');
        const base = {
            fecha: new Date().toISOString(), aprobado_por: quien, tipo_cambio: plan.tipo_cambio, precios: plan.precios, totales: plan.totales,
            lotes: plan.lotes.map(l => ({ lote_id: l.lote_id, lote: l.lote, cultivo: l.cultivo, variedad: l.variedad, area_ha: Number(l.area_ha),
                fecha_siembra_est: l.fecha_siembra_est, rendimiento_meta: l.rendimiento_meta === null ? null : Number(l.rendimiento_meta), costo_ha_bs: l.costo_ha_bs, produccion_t: l.produccion_t }))
        };
        await db.query(`UPDATE planes_campania SET estado = 'aprobado', aprobado_por = $1, aprobado_en = NOW(), linea_base = $2, updated_at = NOW() WHERE id = $3`,
            [quien, JSON.stringify(base), planId]);
        return this.plan(p.campania_id);
    }

    static async reabrir(planId, motivo, quien) {
        const p = (await db.query('SELECT * FROM planes_campania WHERE id = $1', [planId])).rows[0];
        if (!p) throw new ErrorProduccion(404, 'Plan no encontrado');
        if (p.estado !== 'aprobado') throw new ErrorProduccion(400, 'El plan no está aprobado');
        const m = texto(motivo, 500);
        if (!m) throw new ErrorProduccion(400, 'Escriba el motivo para reabrir el plan');
        const nota = `[${new Date().toLocaleDateString('es-BO', { timeZone: 'America/La_Paz' })}] Reabierto por ${quien}: ${m}`;
        await db.query(`UPDATE planes_campania SET estado = 'borrador', observaciones = trim(both E'\n' from coalesce(observaciones, '') || E'\n' || $1), updated_at = NOW() WHERE id = $2`, [nota, planId]);
        return this.plan(p.campania_id);
    }

    // ── El plan completo con todo lo que se calcula ──────────────────────────
    static async plan(campaniaId) {
        const p = (await db.query(`SELECT pc.*, c.codigo AS campania, c.nombre AS campania_nombre FROM planes_campania pc JOIN campanias c ON c.id = pc.campania_id WHERE pc.campania_id = $1`, [campaniaId])).rows[0];
        if (!p) return null;
        const tc = Number(p.tipo_cambio || 6.96);
        const precios = p.precios || {};
        const lotes = (await db.query(`
            SELECT pl.*, pl.fecha_siembra_est::text AS fecha_siembra_est, lm.nombre AS lote, g.nombre AS bloque, pq.nombre AS paquete, pq.moneda
              FROM plan_lotes pl JOIN lotes_mapa lm ON lm.id = pl.lote_id LEFT JOIN grupos_lotes g ON g.id = lm.grupo_id
              LEFT JOIN paquetes_tecnologicos pq ON pq.id = pl.paquete_id
             WHERE pl.plan_id = $1 ORDER BY g.nombre NULLS LAST, lm.nombre, pl.variedad`, [p.id])).rows;
        const paqIds = [...new Set(lotes.map(l => l.paquete_id).filter(Boolean))];
        const items = paqIds.length ? (await db.query(`
            SELECT i.*, pr.nombre AS producto_nombre, pr.stock_actual, pr.unidad::text AS producto_unidad
              FROM paquete_items i LEFT JOIN productos pr ON pr.id = i.producto_id WHERE i.paquete_id = ANY($1) ORDER BY i.orden`, [paqIds])).rows : [];
        const porPaquete = new Map(paqIds.map(id => [id, items.filter(i => i.paquete_id === id)]));
        const aBs = (v, moneda) => (moneda === 'BOB' ? v : v * tc);

        // Pestaña 1 con costos e ingresos por lote
        for (const l of lotes) {
            const its = porPaquete.get(l.paquete_id) || [];
            const ha = Number(l.area_ha);
            const costoHa = its.reduce((t, i) => t + costoItem(i), 0);
            l.costo_ha_bs = l.paquete_id ? n2(aBs(costoHa, l.moneda)) : null;
            l.costo_bs = l.costo_ha_bs === null ? null : n2(l.costo_ha_bs * ha);
            l.produccion_t = l.rendimiento_meta === null ? null : n2(ha * Number(l.rendimiento_meta));
            const precio = precios[l.cultivo] ?? precios[Object.keys(precios).find(k => k.toLowerCase() === String(l.cultivo).toLowerCase())];
            l.precio_bs_t = precio === undefined ? null : Number(precio);
            l.ingreso_bs = l.produccion_t === null || l.precio_bs_t === null ? null : n2(l.produccion_t * l.precio_bs_t);
            l.margen_bs = l.ingreso_bs === null || l.costo_bs === null ? null : n2(l.ingreso_bs - l.costo_bs);
            l.rend_equilibrio = l.costo_ha_bs && l.precio_bs_t ? n2(l.costo_ha_bs / l.precio_bs_t) : null;
        }

        // Pestaña 4: necesidad de insumos (ha × dosis × %) contra el stock de bodega
        const necesidad = new Map();
        for (const l of lotes) {
            for (const i of porPaquete.get(l.paquete_id) || []) {
                if (i.clase !== 'I') continue;
                const k = i.producto_id ? 'p' + i.producto_id : 'd' + String(i.descripcion).toUpperCase() + '|' + (i.unidad || '');
                if (!necesidad.has(k)) necesidad.set(k, { producto_id: i.producto_id, descripcion: i.producto_nombre || i.descripcion, tipo: i.tipo, unidad: i.unidad || i.producto_unidad,
                    cantidad: 0, stock: i.producto_id ? Number(i.stock_actual || 0) : null, costo_bs: 0, sin_precio: false, etapas: new Set() });
                const n = necesidad.get(k);
                const cant = Number(l.area_ha) * Number(i.dosis || 0) * Number(i.porcentaje ?? 100) / 100;
                n.cantidad += cant;
                n.costo_bs += aBs(cant * Number(i.precio || 0), l.moneda);
                if (i.precio === null) n.sin_precio = true;
                n.etapas.add(i.etapa);
            }
        }
        const insumos = [...necesidad.values()].map(n => ({ ...n, cantidad: n2(n.cantidad), costo_bs: n2(n.costo_bs), etapas: [...n.etapas].join(', '),
            faltante: n.stock === null ? null : n2(Math.max(0, n.cantidad - n.stock)) })).sort((a, b) => (b.faltante || 0) - (a.faltante || 0) || a.descripcion.localeCompare(b.descripcion));

        // Cronograma: fecha prevista de cada etapa = siembra prevista + DDS
        const crono = new Map();
        for (const l of lotes) {
            if (!l.fecha_siembra_est) continue;
            const etapas = new Map();
            for (const i of porPaquete.get(l.paquete_id) || []) if (i.dds !== null && !etapas.has(i.etapa)) etapas.set(i.etapa, i.dds);
            if (!etapas.size) etapas.set('Siembra', 0);
            for (const [etapa, dds] of etapas) {
                const fecha = sumarDias(l.fecha_siembra_est, dds);
                const k = etapa + '|' + fecha;
                if (!crono.has(k)) crono.set(k, { etapa, fecha, dds, lotes: [], ha: 0 });
                const c = crono.get(k); c.lotes.push(l.lote); c.ha += Number(l.area_ha);
            }
        }
        const cronograma = [...crono.values()].map(c => ({ ...c, ha: n2(c.ha) })).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.dds - b.dds);

        const [preparacion, recursos] = await Promise.all([
            db.query(`SELECT pp.*, pp.fecha_inicio::text AS fecha_inicio, pp.fecha_fin::text AS fecha_fin, lm.nombre AS lote
                        FROM plan_preparacion pp LEFT JOIN lotes_mapa lm ON lm.id = pp.lote_id WHERE pp.plan_id = $1 ORDER BY pp.fecha_inicio NULLS LAST, lm.nombre, pp.id`, [p.id]).then(r => r.rows),
            db.query(`SELECT * FROM plan_recursos WHERE plan_id = $1 ORDER BY clase, id`, [p.id]).then(r => r.rows)
        ]);
        for (const pp of preparacion) {
            const lote = pp.lote_id ? lotes.find(l => l.lote_id === pp.lote_id) : null;
            const ha = lote ? Number(lote.area_ha) : null;
            pp.ha = ha;
            pp.dias = ha && pp.rendimiento_ha_dia ? n2(ha / Number(pp.rendimiento_ha_dia)) : null;
            pp.diesel_total = ha && pp.diesel_l_ha ? n2(ha * Number(pp.diesel_l_ha)) : null;
        }

        // Plan contra real: ha planificadas y sembradas por lote y variedad
        const real = (await db.query(`SELECT lote_id, upper(cultivo) AS cultivo, upper(coalesce(variedad, '')) AS variedad, sum(area_ha) AS ha FROM siembras WHERE campania_id = $1 GROUP BY 1, 2, 3`, [campaniaId])).rows;
        const realDe = (l) => real.filter(r => r.lote_id === l.lote_id && r.cultivo === String(l.cultivo).toUpperCase() && (!l.variedad || r.variedad === String(l.variedad).toUpperCase()))
            .reduce((t, r) => t + Number(r.ha || 0), 0);
        const planVsReal = lotes.map(l => ({ lote_id: l.lote_id, lote: l.lote, cultivo: l.cultivo, variedad: l.variedad, ha_plan: Number(l.area_ha), ha_real: n2(realDe(l)) }));

        const suma = (k) => n2(lotes.reduce((t, l) => t + Number(l[k] || 0), 0));
        const totales = {
            lotes: lotes.length, ha: suma('area_ha'), produccion_t: suma('produccion_t'), costo_bs: suma('costo_bs'), ingreso_bs: suma('ingreso_bs'),
            margen_bs: lotes.some(l => l.margen_bs !== null) ? suma('margen_bs') : null,
            insumos_faltantes: insumos.filter(i => i.faltante > 0).length, insumos_sin_catalogo: insumos.filter(i => !i.producto_id).length,
            ha_sembradas: n2(planVsReal.reduce((t, r) => t + r.ha_real, 0))
        };
        totales.costo_ha_bs = totales.ha ? n2(totales.costo_bs / totales.ha) : null;
        totales.rend_meta = totales.ha && totales.produccion_t ? n2(totales.produccion_t / totales.ha) : null;
        const escenarios = [-10, 0, 10].map(pct => ({
            pct, ingreso_bs: n2(totales.ingreso_bs * (1 + pct / 100)), margen_bs: n2(totales.ingreso_bs * (1 + pct / 100) - totales.costo_bs)
        }));

        // Índice del Programa Maestro: avance de llenado de cada pestaña
        const completo = (l) => l.cultivo && l.variedad && l.fecha_siembra_est && l.rendimiento_meta !== null && l.densidad;
        const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
        const indice = [
            { modulo: '1. Plan de siembra', responsable: 'Coordinador de Campo', avance: pct(lotes.filter(completo).length, lotes.length), detalle: `${lotes.length} lote(s)` },
            { modulo: '2. Preparación del suelo', responsable: 'Coordinador de Campo', avance: lotes.length ? pct(lotes.filter(l => preparacion.some(pp => pp.lote_id === l.lote_id || !pp.lote_id)).length, lotes.length) : 0, detalle: `${preparacion.length} labor(es)` },
            { modulo: '3. Recursos (personal)', responsable: 'Gerencia / RRHH', avance: recursos.some(r => r.clase === 'personal') ? 100 : 0, detalle: `${recursos.filter(r => r.clase === 'personal').length} persona(s)` },
            { modulo: '4. Insumos y costos', responsable: 'Coordinador de Campo / Compras', avance: lotes.length ? pct(lotes.filter(l => l.paquete_id).length, lotes.length) : 0,
                detalle: `${insumos.length} insumo(s)${totales.insumos_faltantes ? ` · ${totales.insumos_faltantes} por comprar` : ''}` },
            { modulo: '5. Asignación de maquinaria', responsable: 'Encargado de Maquinaria', avance: recursos.some(r => r.clase === 'maquinaria') ? 100 : 0, detalle: `${recursos.filter(r => r.clase === 'maquinaria').length} equipo(s)` }
        ];

        return { ...p, tipo_cambio: tc, precios, lotes, preparacion, recursos, insumos, cronograma, plan_vs_real: planVsReal, totales, escenarios, indice };
    }

    /** Lo que se planea cultivar, filtrado por cultivo, variedad y/o lote — para
     * el informe de "todo lo que se planea cultivar" (ej. solo lo de Soya) con
     * el mapa y las hectáreas de ese recorte. No reemplaza plan(): es una vista
     * recortada de la misma data, para reportar. */
    static async planFiltrado(campaniaId, filtros = {}) {
        const pl = await this.plan(campaniaId);
        if (!pl) return null;
        const norm = (v) => String(v ?? '').trim().toLowerCase();
        const loteId = filtros.lote_id ? Number(filtros.lote_id) : null;
        const coincide = (cultivo, variedad, lote_id) =>
            (!filtros.cultivo || norm(cultivo) === norm(filtros.cultivo)) &&
            (!filtros.variedad || norm(variedad) === norm(filtros.variedad)) &&
            (!loteId || lote_id === loteId);

        const lotes = pl.lotes.filter((l) => coincide(l.cultivo, l.variedad, l.lote_id));
        const plan_vs_real = pl.plan_vs_real.filter((r) => coincide(r.cultivo, r.variedad, r.lote_id));

        // Geometría real de cada lote filtrado, para dibujar el mapa en el PDF
        // (coordenadas [lng, lat] del polígono, igual que usa el boceto de Planificación).
        if (lotes.length) {
            const geo = (await db.query('SELECT id, coordenadas FROM lotes_mapa WHERE id = ANY($1::int[])', [lotes.map((l) => l.lote_id)])).rows;
            const porId = new Map(geo.map((g) => [g.id, g.coordenadas]));
            for (const l of lotes) l.coordenadas = porId.get(l.lote_id) || null;
        }

        const suma = (k) => n2(lotes.reduce((t, l) => t + Number(l[k] || 0), 0));
        const totales = {
            lotes: lotes.length, ha: suma('area_ha'), produccion_t: suma('produccion_t'),
            costo_bs: suma('costo_bs'), ingreso_bs: suma('ingreso_bs'),
            margen_bs: lotes.some((l) => l.margen_bs !== null) ? suma('margen_bs') : null,
            ha_sembradas: n2(plan_vs_real.reduce((t, r) => t + r.ha_real, 0))
        };
        totales.costo_ha_bs = totales.ha ? n2(totales.costo_bs / totales.ha) : null;

        return { ...pl, lotes, plan_vs_real, totales, filtros: { cultivo: filtros.cultivo || null, variedad: filtros.variedad || null, lote_id: loteId } };
    }
}

PlanCampaniaService.ErrorProduccion = ErrorProduccion;
PlanCampaniaService.CLASES = CLASES;
module.exports = PlanCampaniaService;

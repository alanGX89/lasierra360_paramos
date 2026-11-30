/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * TRAZABILIDAD DE INSUMOS — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Qué producto salió de bodega y en qué orden de aplicación se usó, para el
 * contador. Sale de los movimientos de inventario (lo que de verdad movió el
 * stock), ligados a su documento:
 *
 *   Nota de Salida (salida)      → salió para la orden
 *   Nota de Salida (ingreso)     → la nota se anuló y el producto volvió
 *   Devolución (ingreso)         → sobró y volvió a bodega
 *   Consumo neto = salió − anulado − devuelto
 *
 * y se compara con lo que el descargo declara como aplicado. Solo lectura.
 */
'use strict';

const XLSX = require('xlsx');
const db = require('../config/database');

const fechaBO = (d) => d ? new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' }) : null;
const n3 = (v) => Math.round((parseFloat(v) || 0) * 1000) / 1000;

class TrazabilidadInventarioService {
    /**
     * @param {{desde?: string, hasta?: string, campania?: string, producto_id?: number}} filtros
     *        desde/hasta (YYYY-MM-DD) filtran por la fecha en que salió de bodega
     * @returns {Promise<{filas: Array, porProducto: Array, totales: Object}>}
     */
    static async consultar(filtros = {}) {
        const params = [];
        const donde = [];
        const p = (v) => { params.push(v); return '$' + params.length; };
        if (filtros.desde) donde.push(`(t.primera_salida AT TIME ZONE 'America/La_Paz')::date >= ${p(filtros.desde)}::date`);
        if (filtros.hasta) donde.push(`(t.primera_salida AT TIME ZONE 'America/La_Paz')::date <= ${p(filtros.hasta)}::date`);
        if (filtros.campania) donde.push(`o.campania = ${p(filtros.campania)}`);
        if (filtros.producto_id) donde.push(`t.producto_id = ${p(parseInt(filtros.producto_id, 10))}`);

        const { rows } = await db.query(`
            WITH mov AS (
                SELECT m.producto_id, m.tipo, m.documento_tipo, m.cantidad, m.created_at,
                       COALESCE(ns.orden_aplicacion_id, dv.orden_aplicacion_id) AS orden_id,
                       ns.numero_ns, dv.numero_dev
                FROM movimientos_inventario m
                LEFT JOIN notas_salida ns ON m.documento_tipo = 'NS' AND ns.id = m.documento_id
                LEFT JOIN devoluciones dv ON m.documento_tipo = 'DEV' AND dv.id = m.documento_id
                WHERE m.documento_tipo IN ('NS', 'DEV')
            ), t AS (
                SELECT orden_id, producto_id,
                       SUM(CASE WHEN documento_tipo = 'NS' AND tipo = 'salida' THEN cantidad ELSE 0 END) AS salida,
                       SUM(CASE WHEN documento_tipo = 'NS' AND tipo <> 'salida' THEN cantidad ELSE 0 END) AS anulado,
                       SUM(CASE WHEN documento_tipo = 'DEV' THEN cantidad ELSE 0 END) AS devuelto,
                       MIN(created_at) FILTER (WHERE documento_tipo = 'NS' AND tipo = 'salida') AS primera_salida,
                       string_agg(DISTINCT numero_ns, ', ') AS notas,
                       string_agg(DISTINCT numero_dev, ', ') AS devoluciones
                FROM mov
                WHERE orden_id IS NOT NULL
                GROUP BY orden_id, producto_id
            ), aplicado AS (
                SELECT da.orden_aplicacion_id AS orden_id, dp.producto_id,
                       SUM(dp.cantidad_aplicada) AS aplicado,
                       string_agg(DISTINCT da.numero_da, ', ') AS descargos,
                       string_agg(DISTINCT da.estado::text, ', ') AS estado_descargo
                FROM descargos_productos dp
                JOIN descargos_agroquimicos da ON da.id = dp.descargo_id
                WHERE da.estado <> 'borrador'
                GROUP BY 1, 2
            ), lotes AS (
                SELECT orden_id, string_agg(lote, ', ' ORDER BY lote) AS lotes
                FROM orden_lotes GROUP BY orden_id
            )
            SELECT t.*, o.numero_orden, o.fecha_orden, o.campania, o.cultivo, o.variedad, o.tecnico,
                   NULLIF(o.auxiliar_nombre, '') AS ejecutor, o.area_total, o.estado AS estado_orden,
                   l.lotes, pr.nombre AS producto, pr.unidad, pr.categoria,
                   a.aplicado, a.descargos, a.estado_descargo
            FROM t
            JOIN ordenes o ON o.id = t.orden_id
            JOIN productos pr ON pr.id = t.producto_id
            LEFT JOIN lotes l ON l.orden_id = t.orden_id
            LEFT JOIN aplicado a ON a.orden_id = t.orden_id AND a.producto_id = t.producto_id
            ${donde.length ? 'WHERE ' + donde.join(' AND ') : ''}
            ORDER BY t.primera_salida DESC NULLS LAST, o.numero_orden, pr.nombre
        `, params);

        const filas = rows.map(r => {
            const salida = n3(r.salida), anulado = n3(r.anulado), devuelto = n3(r.devuelto);
            const neto = n3(salida - anulado - devuelto);
            const aplicado = r.aplicado != null ? n3(r.aplicado) : null;
            return {
                fecha_salida: fechaBO(r.primera_salida),
                orden_id: r.orden_id, numero_orden: r.numero_orden, estado_orden: r.estado_orden,
                fecha_orden: fechaBO(r.fecha_orden), campania: r.campania, cultivo: r.cultivo, variedad: r.variedad,
                lotes: r.lotes || '', area_ha: n3(r.area_total), tecnico: r.tecnico, ejecutor: r.ejecutor || r.tecnico,
                producto_id: r.producto_id, producto: r.producto, unidad: r.unidad, categoria: r.categoria,
                notas_salida: r.notas || '', devoluciones: r.devoluciones || '', descargos: r.descargos || '',
                salida, anulado, devuelto, neto, aplicado,
                // Lo que salió y no volvió, menos lo que el descargo dice que se aplicó
                diferencia: aplicado != null ? n3(neto - aplicado) : null
            };
        });

        const mapa = new Map();
        for (const f of filas) {
            const g = mapa.get(f.producto_id) || { producto_id: f.producto_id, producto: f.producto, unidad: f.unidad, categoria: f.categoria,
                salida: 0, anulado: 0, devuelto: 0, neto: 0, aplicado: 0, conDescargo: 0, ordenes: new Set() };
            g.salida += f.salida; g.anulado += f.anulado; g.devuelto += f.devuelto; g.neto += f.neto;
            if (f.aplicado != null) { g.aplicado += f.aplicado; g.conDescargo++; }
            g.ordenes.add(f.orden_id);
            mapa.set(f.producto_id, g);
        }
        const porProducto = [...mapa.values()]
            .map(g => ({ ...g, salida: n3(g.salida), anulado: n3(g.anulado), devuelto: n3(g.devuelto), neto: n3(g.neto), aplicado: n3(g.aplicado), ordenes: g.ordenes.size }))
            .sort((a, b) => a.producto.localeCompare(b.producto, 'es'));

        return {
            filas,
            porProducto,
            totales: { ordenes: new Set(filas.map(f => f.orden_id)).size, productos: porProducto.length, filas: filas.length }
        };
    }

    /** Excel con dos hojas: el detalle por orden y el resumen por producto */
    static async excel(filtros = {}, usuario = '') {
        const { filas, porProducto } = await this.consultar(filtros);
        const libro = XLSX.utils.book_new();
        const detalle = filas.map(f => ({
            'Fecha salida': f.fecha_salida, 'Orden': f.numero_orden, 'Estado orden': f.estado_orden, 'Campaña': f.campania,
            'Cultivo': [f.cultivo, f.variedad].filter(Boolean).join(' '), 'Lotes': f.lotes, 'Área (ha)': f.area_ha,
            'Ejecuta': f.ejecutor, 'Producto': f.producto, 'Unidad': f.unidad,
            'Nota(s) de salida': f.notas_salida, 'Salió': f.salida, 'Anulado': f.anulado,
            'Devolución(es)': f.devoluciones, 'Devuelto': f.devuelto, 'Consumo neto': f.neto,
            'Descargo(s)': f.descargos, 'Aplicado según descargo': f.aplicado, 'Diferencia (neto − aplicado)': f.diferencia
        }));
        const resumen = porProducto.map(g => ({
            'Producto': g.producto, 'Unidad': g.unidad, 'Categoría': g.categoria, 'Órdenes': g.ordenes,
            'Salió': g.salida, 'Anulado': g.anulado, 'Devuelto': g.devuelto, 'Consumo neto': g.neto,
            'Aplicado según descargo': g.conDescargo ? g.aplicado : null
        }));
        const hoja = (datos, anchos) => {
            const h = XLSX.utils.json_to_sheet(datos.length ? datos : [{ 'Sin datos': 'No hay movimientos con estos filtros' }]);
            h['!cols'] = anchos.map(w => ({ wch: w }));
            return h;
        };
        XLSX.utils.book_append_sheet(libro, hoja(detalle, [12, 16, 12, 12, 16, 28, 9, 22, 26, 7, 18, 9, 9, 18, 9, 12, 16, 12, 14]), 'Por orden');
        XLSX.utils.book_append_sheet(libro, hoja(resumen, [28, 7, 16, 8, 10, 10, 10, 12, 14]), 'Por producto');
        const filtrosTexto = [
            filtros.desde && `desde ${filtros.desde}`, filtros.hasta && `hasta ${filtros.hasta}`,
            filtros.campania && `campaña ${filtros.campania}`, filtros.producto_id && porProducto[0] && `producto ${porProducto[0].producto}`
        ].filter(Boolean).join(', ') || 'sin filtros';
        const info = XLSX.utils.aoa_to_sheet([
            ['Trazabilidad de insumos — LaSierra360'],
            ['Generado', new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz', hour12: false })],
            ['Por', usuario],
            ['Filtros', filtrosTexto],
            [],
            ['Salió', 'Lo que salió de bodega con la Nota de Salida de la orden'],
            ['Anulado', 'Lo que volvió porque la Nota de Salida se anuló'],
            ['Devuelto', 'Lo que sobró y volvió a bodega con una Devolución'],
            ['Consumo neto', 'Salió − Anulado − Devuelto'],
            ['Aplicado según descargo', 'Lo que quien ejecutó declara haber aplicado (descargos registrados o validados)']
        ]);
        info['!cols'] = [{ wch: 24 }, { wch: 70 }];
        XLSX.utils.book_append_sheet(libro, info, 'Cómo leerlo');
        return XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
    }
}

module.exports = TrazabilidadInventarioService;

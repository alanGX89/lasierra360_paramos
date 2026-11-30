/**
 * Revierte, con mucho cuidado, lo que la carga de "INVENTARIO INV2026_11_19.xlsx"
 * hizo sobre las filas que estaban OCULTAS en ese Excel (134 de 222 — todas con
 * Stock = 0 en el Excel), que no debían haberse cargado.
 *
 * No borra nada a ciegas: usa el propio historial que dejó la carga original
 * (movimientos_inventario, con el motivo "...desde Excel (INVENTARIO...)") para
 * saber, por cada producto de una fila oculta, qué le tocó exactamente:
 *
 *   - Si el producto lo CREÓ la carga (no existía antes): se borra por completo
 *     (producto, sus lotes, su stock, sus movimientos) — PERO primero se revisa,
 *     en TODAS las tablas que tengan una columna producto_id, que nada más lo
 *     esté usando ya (una Orden de Aplicación, un Descargo, etc.). Si algo lo usa,
 *     NO se borra: queda marcado para revisar a mano.
 *   - Si el producto YA EXISTÍA (solo se le ajustó el stock): no se borra, se le
 *     agrega un movimiento de ajuste que lo regresa al stock que tenía antes
 *     (quedando en el historial, no se oculta que pasó).
 *   - Si se le había agregado un lote informativo de vencimiento (cantidad 0,
 *     agregado por el script de vencimientos), ese lote se borra.
 *
 * Las 88 filas que SÍ estaban visibles en el Excel no se tocan para nada.
 *
 * Uso:
 *   node --env-file=.env scripts/revertir-filas-ocultas-excel.js                 # simulación
 *   node --env-file=.env scripts/revertir-filas-ocultas-excel.js --aplicar
 * En Docker: docker exec lasierra360-app node scripts/revertir-filas-ocultas-excel.js --aplicar
 */
'use strict';

const path = require('path');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');
const ARCHIVO = (args.find(a => a.startsWith('--archivo=')) || '').slice(10)
    || path.resolve(__dirname, '../docs/data/INVENTARIO INV2026_11_19.xlsx');

const MOTIVO_CREACION = 'Carga inicial desde Excel (INVENTARIO INV2026_11_19.xlsx)';
const MOTIVO_AJUSTE = 'Recuento desde Excel (INVENTARIO INV2026_11_19.xlsx):';
const MOTIVO_REVERTIDO = 'Revertido: fila oculta del Excel';
// Nada creado ANTES de este día pudo venir de esta carga: protege productos viejos que, por pura
// coincidencia de nombre con una fila oculta y por no tener movimientos propios, parecerían "seguros
// de borrar" sin serlo (ya existían desde antes, de alguna carga/semilla anterior).
const CREADO_DESDE = '2026-11-19';

async function main() {
    const wb = XLSX.readFile(ARCHIVO, { cellStyles: true });
    const ws = wb.Sheets['INVENTARIO'];
    if (!ws) throw new Error(`No se encontró la hoja "INVENTARIO" en ${ARCHIVO}`);
    const filas = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const ocultasSet = new Set((ws['!rows'] || []).map((r, i) => (r && r.hidden ? i + 1 : null)).filter(x => x !== null));

    const nombresOcultos = [];
    filas.forEach((r, i) => {
        const filaExcel = i + 1;
        if (filaExcel < 5 || !r[0] || !String(r[0]).trim()) return;
        if (ocultasSet.has(filaExcel)) nombresOcultos.push(String(r[0]).trim());
    });
    console.log(`Filas ocultas detectadas en el Excel: ${nombresOcultos.length}`);

    // Todas las tablas con una columna producto_id, para el chequeo de seguridad antes de borrar
    const tablasConProductoId = (await db.query(`
        SELECT table_name FROM information_schema.columns
        WHERE column_name = 'producto_id' AND table_schema = 'public'
    `)).rows.map(r => r.table_name);
    const TABLAS_PROPIAS_DE_LA_CARGA = new Set(['movimientos_inventario', 'inventario_stock', 'lotes_ingreso', 'cargas_inventario_items']);
    const tablasAVerificar = tablasConProductoId.filter(t => !TABLAS_PROPIAS_DE_LA_CARGA.has(t));
    console.log(`Tablas a revisar antes de borrar un producto: ${tablasAVerificar.join(', ')}`);

    const plan = { borrarProducto: [], revertirStock: [], borrarSoloLote: [], noEncontrados: [], conUsoReal: [] };

    for (const nombre of nombresOcultos) {
        const { rows: [prod] } = await db.query(
            'SELECT id, nombre_comercial, created_at FROM productos WHERE LOWER(TRIM(nombre_comercial)) = $1 OR LOWER(TRIM(nombre)) = $1',
            [nombre.toLowerCase().trim()]
        );
        if (!prod) { plan.noEncontrados.push(nombre); continue; }

        // TODOS los movimientos del producto, no solo los de esta carga: si tiene alguno que NO sea
        // mío, es un producto real con historia propia (no se borra, como mucho se revierte el ajuste).
        const { rows: movsTodos } = await db.query(
            `SELECT tipo, motivo, stock_anterior FROM movimientos_inventario WHERE producto_id = $1 ORDER BY id`,
            [prod.id]
        );
        const esDeLaCarga = (m) => m.motivo && (
            m.motivo.startsWith(MOTIVO_CREACION) || m.motivo.startsWith(MOTIVO_AJUSTE) || m.motivo.startsWith(MOTIVO_REVERTIDO)
        );
        const tieneHistoriaPropia = movsTodos.some(m => !esDeLaCarga(m));
        const ajuste = movsTodos.find(m => m.motivo && m.motivo.startsWith(MOTIVO_AJUSTE));
        const yaRevertido = movsTodos.some(m => m.motivo && m.motivo.startsWith(MOTIVO_REVERTIDO));

        // Lote informativo de vencimiento que el segundo script le haya agregado
        const { rows: lotesInfo } = await db.query(
            `SELECT id FROM lotes_ingreso WHERE producto_id = $1 AND cantidad_unidades = 0 AND estado_contable = 'PROCESADO'`,
            [prod.id]
        );

        const esDeEstaCarga = prod.created_at && new Date(prod.created_at).toISOString().slice(0, 10) >= CREADO_DESDE;

        if (!tieneHistoriaPropia && !ajuste && esDeEstaCarga) {
            // Sin ningún movimiento real propio (puede que tampoco tenga movimiento de "alta" porque
            // se creó con stock 0) Y creado el mismo día de esta carga: no hay nada legítimo que
            // perder, es seguro borrarlo por completo.
            // ¿Algo más ya usa este producto, fuera de lo que generó la propia carga?
            let usoReal = [];
            for (const tabla of tablasAVerificar) {
                const { rows: [c] } = await db.query(`SELECT count(*)::int AS n FROM ${tabla} WHERE producto_id = $1`, [prod.id]);
                if (c.n > 0) usoReal.push(`${tabla} (${c.n})`);
            }
            if (usoReal.length) {
                plan.conUsoReal.push({ id: prod.id, nombre: prod.nombre_comercial, usoReal });
            } else {
                plan.borrarProducto.push({ id: prod.id, nombre: prod.nombre_comercial });
            }
        } else if (ajuste && yaRevertido) {
            plan.sinTocar = (plan.sinTocar || 0) + 1; // ya se revirtió antes, no se repite
        } else if (ajuste) {
            plan.revertirStock.push({
                id: prod.id, nombre: prod.nombre_comercial,
                stockAnterior: parseFloat(ajuste.stock_anterior),
                loteInfoId: lotesInfo.map(l => l.id)
            });
        } else if (lotesInfo.length) {
            plan.borrarSoloLote.push({ id: prod.id, nombre: prod.nombre_comercial, loteInfoId: lotesInfo.map(l => l.id) });
        } else {
            plan.sinTocar = (plan.sinTocar || 0) + 1; // la carga no tocó este producto: nada que revertir
        }
    }

    console.log(`\n${APLICAR ? 'REVIRTIENDO' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'}`);
    console.log(`${plan.borrarProducto.length} productos para borrar por completo (los creó la carga, nada más los usa)`);
    console.log(`${plan.revertirStock.length} productos para devolver su stock anterior (ya existían)`);
    console.log(`${plan.borrarSoloLote.length} con solo un lote informativo de vencimiento para quitar`);
    console.log(`${plan.noEncontrados.length} no se encontraron en la base (ya no existen o el nombre no coincide)`);
    console.log(`${plan.sinTocar || 0} la carga no los tocó (nada que revertir)`);
    if (plan.conUsoReal.length) {
        console.log(`\n⚠️  ${plan.conUsoReal.length} producto(s) los creó la carga PERO ya los está usando algo más — NO se tocan, revisar a mano:`);
        plan.conUsoReal.forEach(p => console.log(`   ${p.nombre}: usado en ${p.usoReal.join(', ')}`));
    }
    if (plan.borrarProducto.length) {
        console.log(`\nSe borran por completo:`);
        plan.borrarProducto.forEach(p => console.log(`   ${p.nombre}`));
    }
    if (plan.revertirStock.length) {
        console.log(`\nVuelven a su stock anterior:`);
        plan.revertirStock.forEach(p => console.log(`   ${p.nombre}: → ${p.stockAnterior}`));
    }

    if (!APLICAR) { console.log('\n(Simulación: nada se guardó. Agregar --aplicar para revertir de verdad.)'); return; }

    const usuario = (await db.query(`SELECT id FROM usuarios WHERE rol = 'administrador' AND activo ORDER BY id LIMIT 1`)).rows[0];
    const cliente = await db.getClient();
    try {
        await cliente.query('BEGIN');

        for (const p of plan.borrarProducto) {
            await cliente.query('DELETE FROM movimientos_inventario WHERE producto_id = $1', [p.id]);
            await cliente.query('DELETE FROM productos WHERE id = $1', [p.id]); // cascada: lotes_ingreso, inventario_stock, precios_costos_log
        }

        for (const p of plan.revertirStock) {
            const { rows: [stockActual] } = await cliente.query('SELECT stock_total FROM inventario_stock WHERE producto_id = $1 FOR UPDATE', [p.id]);
            const actual = parseFloat(stockActual ? stockActual.stock_total : 0);
            await cliente.query('UPDATE inventario_stock SET stock_total = $1, ultima_actualizacion = CURRENT_TIMESTAMP WHERE producto_id = $2', [p.stockAnterior, p.id]);
            await cliente.query(`
                INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_resultante, motivo, usuario_id)
                VALUES ($1, 'ajuste', $2, $3, $4, $5, $6)
            `, [p.id, p.stockAnterior - actual, actual, p.stockAnterior,
                'Revertido: fila oculta del Excel (INVENTARIO INV2026_11_19.xlsx), no debía cargarse', usuario ? usuario.id : null]);
            if (p.loteInfoId.length) await cliente.query('DELETE FROM lotes_ingreso WHERE id = ANY($1)', [p.loteInfoId]);
        }

        for (const p of plan.borrarSoloLote) {
            await cliente.query('DELETE FROM lotes_ingreso WHERE id = ANY($1)', [p.loteInfoId]);
        }

        await cliente.query('COMMIT');
        console.log(`\n✓ Listo: ${plan.borrarProducto.length} borrados, ${plan.revertirStock.length} con stock devuelto, ${plan.borrarSoloLote.length} lotes informativos quitados.`);
    } catch (e) {
        await cliente.query('ROLLBACK');
        throw e;
    } finally { cliente.release(); }
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

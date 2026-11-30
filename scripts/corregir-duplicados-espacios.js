/**
 * Corrige productos duplicados por un problema de espacios/mayúsculas entre el nombre
 * tal cual venía en "INVENTARIO INV2026_11_19.xlsx" y el nombre ya existente en el
 * sistema (ej. Excel traía "Terrano  Max" con doble espacio, y ya existía "Terrano Max"
 * con uno solo — la carga no los reconoció como el mismo producto y creó uno aparte).
 *
 * Por cada producto creado por esta carga (creado el mismo día, ver CREADO_DESDE) que
 * coincide, ignorando mayúsculas y espacios de más, con uno que YA existía de antes:
 *   - El producto viejo recibe el stock y la fecha de vencimiento del Excel (lo que
 *     el duplicado nuevo ya tenía correcto), con un movimiento de ajuste en su historial.
 *   - El producto duplicado (el nuevo) se borra por completo — primero se verifica,
 *     en TODAS las tablas con columna producto_id, que nada más lo esté usando ya.
 *
 * Uso:
 *   node --env-file=.env scripts/corregir-duplicados-espacios.js                 # simulación
 *   node --env-file=.env scripts/corregir-duplicados-espacios.js --aplicar
 * En Docker: docker exec lasierra360-app node scripts/corregir-duplicados-espacios.js --aplicar
 */
'use strict';

const db = require('../src/backend/config/database');
const ProductoRepository = require('../src/backend/repositories/ProductoRepository');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');
const CREADO_DESDE = '2026-11-19';
const norm = (s) => String(s || '').toLowerCase().trim().replace(/\s+/g, ' ');

async function main() {
    const nuevos = (await db.query('SELECT id, nombre_comercial, created_at FROM productos WHERE created_at >= $1', [CREADO_DESDE])).rows;
    const viejos = (await db.query('SELECT id, nombre_comercial, created_at FROM productos WHERE created_at < $1', [CREADO_DESDE])).rows;

    const viejosPorNorm = new Map();
    for (const v of viejos) {
        const n = norm(v.nombre_comercial);
        if (!viejosPorNorm.has(n)) viejosPorNorm.set(n, []);
        viejosPorNorm.get(n).push(v);
    }

    const tablasConProductoId = (await db.query(`
        SELECT table_name FROM information_schema.columns
        WHERE column_name = 'producto_id' AND table_schema = 'public'
    `)).rows.map(r => r.table_name);
    const TABLAS_PROPIAS = new Set(['movimientos_inventario', 'inventario_stock', 'lotes_ingreso', 'cargas_inventario_items']);
    const tablasAVerificar = tablasConProductoId.filter(t => !TABLAS_PROPIAS.has(t));

    const plan = [];
    const ambiguos = [];
    for (const nu of nuevos) {
        const candidatos = viejosPorNorm.get(norm(nu.nombre_comercial));
        if (!candidatos || !candidatos.length) continue;
        if (candidatos.length > 1) { ambiguos.push({ nuevo: nu, candidatos }); continue; }
        const viejo = candidatos[0];

        const { rows: usoReal } = await (async () => {
            const encontrados = [];
            for (const tabla of tablasAVerificar) {
                const { rows: [c] } = await db.query(`SELECT count(*)::int AS n FROM ${tabla} WHERE producto_id = $1`, [nu.id]);
                if (c.n > 0) encontrados.push(`${tabla} (${c.n})`);
            }
            return { rows: encontrados };
        })();

        const { rows: [stockNuevo] } = await db.query('SELECT stock_total FROM inventario_stock WHERE producto_id = $1', [nu.id]);
        const { rows: [loteNuevo] } = await db.query(
            `SELECT capacidad_envase, fecha_vencimiento FROM lotes_ingreso WHERE producto_id = $1 AND cantidad_unidades > 0 ORDER BY fecha_ingreso DESC LIMIT 1`, [nu.id]);

        plan.push({
            idNuevo: nu.id, nombreNuevo: nu.nombre_comercial,
            idViejo: viejo.id, nombreViejo: viejo.nombre_comercial,
            stockExcel: stockNuevo ? parseFloat(stockNuevo.stock_total) : 0,
            envase: loteNuevo ? loteNuevo.capacidad_envase : null,
            vencimiento: loteNuevo ? loteNuevo.fecha_vencimiento : null,
            usoReal
        });
    }

    console.log(`\n${APLICAR ? 'CORRIGIENDO' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'} — duplicados por espacios/mayúsculas`);
    console.log(`Tablas a revisar antes de borrar un duplicado: ${tablasAVerificar.join(', ')}`);
    console.log(`${plan.length} duplicado(s) encontrado(s)`);
    if (ambiguos.length) {
        console.log(`\n⚠️  ${ambiguos.length} con más de una coincidencia posible — no se tocan, revisar a mano:`);
        ambiguos.forEach(a => console.log(`   "${a.nuevo.nombre_comercial}" podría ser: ${a.candidatos.map(c => `"${c.nombre_comercial}" (id ${c.id})`).join(' / ')}`));
    }
    plan.forEach(p => {
        console.log(`\n   "${p.nombreNuevo}" (id ${p.idNuevo}, nuevo) == "${p.nombreViejo}" (id ${p.idViejo}, ya existía)`);
        console.log(`     → el viejo recibe stock ${p.stockExcel}${p.vencimiento ? `, vence ${new Date(p.vencimiento).toISOString().slice(0, 10)}` : ''}; el nuevo se borra`);
        if (p.usoReal.length) console.log(`     ⚠️  el nuevo ya está en uso en: ${p.usoReal.join(', ')} — NO se va a borrar, revisar a mano`);
    });

    if (!APLICAR) { console.log('\n(Simulación: nada se guardó. Agregar --aplicar para corregir de verdad.)'); return; }

    const usuario = (await db.query(`SELECT id FROM usuarios WHERE rol = 'administrador' AND activo ORDER BY id LIMIT 1`)).rows[0];
    const repo = new ProductoRepository();
    let corregidos = 0, saltados = 0;
    for (const p of plan) {
        if (p.usoReal.length) { saltados++; continue; }
        const cliente = await db.getClient();
        try {
            await cliente.query('BEGIN');
            await cliente.query(
                'UPDATE inventario_stock SET stock_total = $1, ultima_actualizacion = CURRENT_TIMESTAMP WHERE producto_id = $2',
                [p.stockExcel, p.idViejo]
            );
            await cliente.query(`
                INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, stock_resultante, motivo, usuario_id)
                VALUES ($1, 'ajuste', $2, $2, $3, $4)
            `, [p.idViejo, p.stockExcel,
                `Fusionado con duplicado "${p.nombreNuevo}" creado por error de espacios al cargar INVENTARIO INV2026_11_19.xlsx`,
                usuario ? usuario.id : null]);
            if (p.vencimiento) {
                await cliente.query(`
                    INSERT INTO lotes_ingreso (producto_id, cantidad_unidades, capacidad_envase, fecha_vencimiento, ingresado_por_user, estado_contable)
                    VALUES ($1, 0, $2, $3, $4, 'PROCESADO')
                `, [p.idViejo, p.envase || 1, p.vencimiento, usuario ? usuario.id : null]);
            }
            await cliente.query('DELETE FROM movimientos_inventario WHERE producto_id = $1', [p.idNuevo]);
            await cliente.query('DELETE FROM productos WHERE id = $1', [p.idNuevo]); // cascada: lotes_ingreso, inventario_stock
            await cliente.query('COMMIT');
            corregidos++;
        } catch (e) {
            await cliente.query('ROLLBACK');
            throw e;
        } finally { cliente.release(); }
    }
    console.log(`\n✓ Listo: ${corregidos} fusionados, ${saltados} saltados por estar ya en uso.`);
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

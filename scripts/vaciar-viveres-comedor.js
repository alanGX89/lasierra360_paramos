/**
 * Vacía el historial de Víveres (comedor) para empezar de cero: compras, salidas
 * a la cocina y ajustes por conteo (todo comedor_movimientos). Los saldos de los
 * productos vuelven a cero.
 *
 * NO toca: la lista de productos (comedor_productos) — se conserva el catálogo
 * (nombre, unidad, categoría, mínimo). Tampoco toca comensales ni la planilla
 * (comedor_comensales, comedor_raciones), ni nada de agroquímicos o Inventario
 * General.
 *
 * Nada en la base tiene una llave foránea hacia comedor_movimientos, así que es
 * la única tabla que se vacía.
 *
 * Uso:
 *   node --env-file=.env scripts/vaciar-viveres-comedor.js                 # solo muestra, no borra
 *   node --env-file=.env scripts/vaciar-viveres-comedor.js --aplicar
 * En Docker: docker exec lasierra360-app node scripts/vaciar-viveres-comedor.js --aplicar
 */
'use strict';

const db = require('../src/backend/config/database');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');

async function main() {
    const { rows: [c] } = await db.query(`SELECT count(*)::int AS n FROM comedor_movimientos`);
    const { rows: porTipo } = await db.query(`SELECT tipo, count(*)::int AS n FROM comedor_movimientos GROUP BY tipo ORDER BY tipo`);
    const { rows: [p] } = await db.query(`SELECT count(*)::int AS n FROM comedor_productos`);

    console.log(`\n${APLICAR ? 'VACIANDO' : 'SOLO REVISIÓN (sin --aplicar no se borra nada)'}`);
    console.log('\ncomedor_movimientos (compras + salidas + ajustes) — se borra todo:');
    porTipo.forEach(t => console.log(`   ${t.tipo.padEnd(10)} ${t.n}`));
    console.log(`   ${'TOTAL'.padEnd(10)} ${c.n}`);
    console.log(`\ncomedor_productos — NO se toca, se mantiene el catálogo (${p.n} productos).`);
    console.log('NO se tocan: comensales, planilla, agroquímicos, Inventario General, usuarios.');

    if (!APLICAR) { console.log('\n(Solo revisión: nada se borró. Agregar --aplicar para vaciar de verdad.)'); return; }

    await db.query(`TRUNCATE comedor_movimientos RESTART IDENTITY`);
    await db.query(`ALTER SEQUENCE comedor_registro_seq RESTART WITH 1`);
    console.log(`\n✓ Listo: ${c.n} movimientos borrados. Los saldos de víveres quedan en cero, listos para registrar compras desde cero.`);
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

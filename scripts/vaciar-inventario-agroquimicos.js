/**
 * Vacía por completo el inventario de agroquímicos y todo lo que depende de él
 * (Órdenes de Aplicación, Notas de Salida, Devoluciones, Descargos, con sus
 * líneas de detalle, stock, lotes y movimientos) — para volver a cargar desde
 * cero con "INVENTARIO INV2026_11_19.xlsx" como único origen de verdad.
 *
 * NO toca: categorías de producto, unidades de medida, monedas (catálogos fijos),
 * usuarios, Inventario General (equipos), ni nada de Campañas/Siembras/Planificación.
 *
 * Calcula la lista de tablas a vaciar en el momento (recorriendo las llaves foráneas
 * reales de la base, como hace TRUNCATE ... CASCADE), y muestra cuántas filas tiene
 * cada una ANTES de tocar nada — así se ve si algo fuera de lo esperado (ej. datos
 * reales en costos_siembra u otra tabla) quedaría afectado, antes de decidir.
 *
 * Uso:
 *   node --env-file=.env scripts/vaciar-inventario-agroquimicos.js                 # solo muestra, no borra
 *   node --env-file=.env scripts/vaciar-inventario-agroquimicos.js --aplicar
 * En Docker: docker exec lasierra360-app node scripts/vaciar-inventario-agroquimicos.js --aplicar
 */
'use strict';

const db = require('../src/backend/config/database');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');

const RAIZ = ['productos', 'ordenes', 'notas_salida', 'devoluciones', 'descargos_agroquimicos'];
// Catálogos de carga/costeo que son parte del mismo "empezar de cero", aunque no
// cuelguen de productos por una FK que TRUNCATE CASCADE detecte solo:
const EXTRA = ['cargas_inventario', 'cargas_inventario_items'];

async function tablasAfectadas() {
    const visitado = new Set(RAIZ);
    let frontera = [...RAIZ];
    while (frontera.length) {
        const r = await db.query(`
            SELECT DISTINCT tc.table_name AS hijo, ccu.table_name AS padre
            FROM information_schema.table_constraints tc
            JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
            WHERE tc.constraint_type = 'FOREIGN KEY' AND ccu.table_name = ANY($1)
        `, [frontera]);
        const nuevos = [...new Set(r.rows.map(x => x.hijo))].filter(h => !visitado.has(h));
        nuevos.forEach(n => visitado.add(n));
        frontera = nuevos;
    }
    EXTRA.forEach(t => visitado.add(t));
    return [...visitado];
}

async function main() {
    const tablas = await tablasAfectadas();
    console.log(`\n${APLICAR ? 'VACIANDO' : 'SOLO REVISIÓN (sin --aplicar no se borra nada)'}`);
    console.log('Tablas que se vaciarían, con cuántas filas tienen ahora:\n');
    let totalFilas = 0;
    for (const t of tablas.sort()) {
        const { rows: [c] } = await db.query(`SELECT count(*)::int AS n FROM ${t}`);
        totalFilas += c.n;
        console.log(`   ${t.padEnd(32)} ${c.n}`);
    }
    console.log(`\nTotal: ${totalFilas} filas en ${tablas.length} tablas.`);
    console.log('\nNO se tocan: categorias_producto, unidades_medida, monedas, usuarios, Inventario General, Campañas/Siembras/Planificación.');

    if (!APLICAR) { console.log('\n(Solo revisión: nada se borró. Agregar --aplicar para vaciar de verdad.)'); return; }

    await db.query(`TRUNCATE ${tablas.join(', ')} RESTART IDENTITY CASCADE`);
    console.log(`\n✓ Listo: ${tablas.length} tablas vaciadas. Ahora se puede cargar "INVENTARIO INV2026_11_19.xlsx" desde cero.`);
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

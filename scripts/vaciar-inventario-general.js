/**
 * Vacía por completo el Inventario General (equipos, herramientas y bienes) para
 * empezar de cero: ítems, fotos y el historial de movimientos.
 *
 * NO toca: categorías (inv_gral_categorias) ni propiedades/dueños (inv_gral_propiedades)
 * — son catálogos que se reutilizan, no datos de un ítem en particular. Tampoco toca
 * nada de agroquímicos, Campañas/Siembras/Planificación ni usuarios.
 *
 * Calcula la lista de tablas a vaciar en el momento (recorriendo las llaves foráneas
 * reales de la base), y muestra cuántas filas tiene cada una ANTES de tocar nada.
 *
 * Las FOTOS en sí (los archivos en public/uploads/inventario-general) no se borran
 * del disco con este script — solo las filas que las referencian en la base. Si
 * también quieres borrar los archivos, hazlo aparte:
 *   docker exec lasierra360-app sh -c 'rm -f /app/public/uploads/inventario-general/*.jpg /app/public/uploads/inventario-general/*.jpeg /app/public/uploads/inventario-general/*.png /app/public/uploads/inventario-general/*.webp'
 *
 * Uso:
 *   node --env-file=.env scripts/vaciar-inventario-general.js                 # solo muestra, no borra
 *   node --env-file=.env scripts/vaciar-inventario-general.js --aplicar
 * En Docker: docker exec lasierra360-app node scripts/vaciar-inventario-general.js --aplicar
 */
'use strict';

const db = require('../src/backend/config/database');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');

const RAIZ = ['inv_gral_items'];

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
    console.log('\nNO se tocan: inv_gral_categorias, inv_gral_propiedades (catálogos), agroquímicos, Campañas/Siembras/Planificación, usuarios.');
    console.log('Nota: esto no borra los archivos de fotos en disco, solo las filas que las referencian (ver comentario arriba del script).');

    if (!APLICAR) { console.log('\n(Solo revisión: nada se borró. Agregar --aplicar para vaciar de verdad.)'); return; }

    await db.query(`TRUNCATE ${tablas.join(', ')} RESTART IDENTITY CASCADE`);
    console.log(`\n✓ Listo: ${tablas.length} tablas vaciadas. El Inventario General queda en cero, listo para cargar desde cero.`);
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

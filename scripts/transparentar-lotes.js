/**
 * Pone en 0 la opacidad de relleno de TODOS los lotes activos (quedan solo
 * con su borde, sin tapar la imagen satelital ni las capas de ambientes/NDVI
 * debajo). No toca el color de borde, el grupo ni la geometría.
 *
 * Uso:
 *   node --env-file=.env.agroparamo scripts/transparentar-lotes.js                 # solo muestra, no aplica
 *   node --env-file=.env.agroparamo scripts/transparentar-lotes.js --aplicar
 * En Docker:
 *   docker compose --env-file .env.agroparamo -p agroparamo -f docker-compose.agroparamo.yml exec app \
 *     node scripts/transparentar-lotes.js --aplicar
 */
'use strict';

const db = require('../src/backend/config/database');

const APLICAR = process.argv.includes('--aplicar');

async function main() {
    const { rows: [c] } = await db.query(
        `SELECT count(*) FILTER (WHERE activo)                                   AS activos,
                count(*) FILTER (WHERE activo AND coalesce(opacidad, 0) > 0)     AS con_relleno
         FROM lotes_mapa`
    );
    console.log(`\nLotes activos: ${c.activos}`);
    console.log(`Con relleno visible (opacidad > 0): ${c.con_relleno}`);

    if (!APLICAR) {
        console.log('\n(Solo revisión: nada se cambió. Agregar --aplicar para transparentar de verdad.)');
        return;
    }

    const { rowCount } = await db.query(`UPDATE lotes_mapa SET opacidad = 0 WHERE activo AND coalesce(opacidad, 0) > 0`);
    console.log(`\n✓ Listo: ${rowCount} lote(s) quedaron con relleno transparente (solo borde visible).`);
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

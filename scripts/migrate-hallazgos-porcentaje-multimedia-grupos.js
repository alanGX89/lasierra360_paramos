/**
 * Migración 020 — % de incidencia por hallazgo + evidencia por grupo
 * Ejecutar una sola vez: node scripts/migrate-hallazgos-porcentaje-multimedia-grupos.js
 */
const path = require('path');
const fs   = require('fs');
const db   = require('../src/backend/config/database');

async function run() {
    const sql = fs.readFileSync(
        path.join(__dirname, '../database/postgresql/020_hallazgos_porcentaje_multimedia_grupos.sql'),
        'utf8'
    );
    try {
        await db.query(sql);
        console.log('✓ Migración 020 aplicada — columna porcentaje + tabla multimedia_grupo_fitosanitario');
    } catch (err) {
        console.error('✗ Error en migración 020:', err.message);
        process.exit(1);
    } finally {
        await db.end?.();
        process.exit(0);
    }
}

run();

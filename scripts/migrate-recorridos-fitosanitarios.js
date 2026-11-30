/**
 * Migración 016 — Recorridos fitosanitarios
 * Ejecutar una sola vez: node scripts/migrate-recorridos-fitosanitarios.js
 */
const path = require('path');
const fs   = require('fs');
const db   = require('../src/backend/config/database');

async function run() {
    const sql = fs.readFileSync(
        path.join(__dirname, '../database/postgresql/016_recorridos_fitosanitarios.sql'),
        'utf8'
    );
    try {
        await db.query(sql);
        console.log('✓ Migración 016 aplicada — tabla recorridos_fitosanitarios creada');
    } catch (err) {
        console.error('✗ Error en migración 016:', err.message);
        process.exit(1);
    } finally {
        await db.end?.();
        process.exit(0);
    }
}

run();

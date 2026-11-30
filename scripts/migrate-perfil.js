const fs = require('fs');
const path = require('path');
const db = require('../src/backend/config/database');

async function migrate() {
    try {
        console.log('Iniciando migracion: Perfil de usuario + Buzon de sugerencias');
        const sqlPath = path.join(__dirname, '../database/postgresql/025_perfil_buzon.sql');
        const sql = fs.readFileSync(sqlPath, 'utf8');

        await db.query(sql);
        console.log('Migracion exitosa.');
    } catch (error) {
        console.error('Error durante la migracion:', error);
        process.exitCode = 1;
    } finally {
        await db.closePool();
    }
}

migrate();

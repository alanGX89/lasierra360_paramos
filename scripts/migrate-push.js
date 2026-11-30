const fs = require('fs');
const path = require('path');
const db = require('../src/backend/config/database');

async function migrate() {
    try {
        console.log('Iniciando migracion: Push Notifications');
        const sqlPath = path.join(__dirname, '../database/postgresql/006_push_notifications.sql');
        const sql = fs.readFileSync(sqlPath, 'utf8');

        await db.query(sql);
        console.log('Migracion exitosa.');
    } catch (error) {
        console.error('Error durante la migracion:', error);
    } finally {
        await db.closePool();
    }
}

migrate();

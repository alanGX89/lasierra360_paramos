/**
 * Script para inicializar la base de datos SQLite
 * Ejecutar: npm run init-db
 */

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'database', 'lotes.db');
const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');

console.log('Inicializando base de datos...');

// Crear la base de datos
const db = new Database(dbPath);

// Leer y ejecutar el esquema
const schema = fs.readFileSync(schemaPath, 'utf8');

// Ejecutar cada statement por separado
const statements = schema.split(';').filter(s => s.trim());

statements.forEach(statement => {
    if (statement.trim()) {
        try {
            db.exec(statement);
        } catch (err) {
            // Ignorar errores de "ya existe"
            if (!err.message.includes('already exists')) {
                console.error('Error en statement:', statement.substring(0, 50) + '...');
                console.error(err.message);
            }
        }
    }
});

console.log('Base de datos creada en:', dbPath);
console.log('Tablas creadas: lotes, clientes, ventas, proyectos');

// Verificar datos
const lotes = db.prepare('SELECT COUNT(*) as count FROM lotes').get();
console.log(`Lotes de ejemplo insertados: ${lotes.count}`);

db.close();
console.log('Inicialización completada.');

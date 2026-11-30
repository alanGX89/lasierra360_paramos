/**
 * ═══════════════════════════════════════════════════════════════════════
 * SCRIPT DE RESET DE BASE DE DATOS
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Este script elimina la base de datos existente y reinicia el servidor
 * para crear una base de datos limpia con usuarios por defecto.
 *
 * Uso: npm run reset-db
 *
 * @version 2.0.0
 * @date 2026-01-25
 */

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// Ruta a la base de datos
const dbPath = path.join(__dirname, '../database/database.sqlite');

console.log('═══════════════════════════════════════════════════════════════');
console.log('  RESET DE BASE DE DATOS - Sistema Río Verde');
console.log('═══════════════════════════════════════════════════════════════\n');

// Verificar si existe la base de datos
if (fs.existsSync(dbPath)) {
    console.log('✓ Base de datos encontrada en:', dbPath);

    try {
        // Eliminar base de datos
        fs.unlinkSync(dbPath);
        console.log('✓ Base de datos eliminada exitosamente\n');
    } catch (error) {
        console.error('❌ Error al eliminar la base de datos:', error.message);
        process.exit(1);
    }
} else {
    console.log('⚠ No se encontró base de datos existente\n');
}

console.log('Iniciando servidor para crear nueva base de datos...\n');
console.log('═══════════════════════════════════════════════════════════════\n');

// Iniciar el servidor
exec('node index.js', (error, stdout, stderr) => {
    if (error) {
        console.error('❌ Error al iniciar servidor:', error.message);
        return;
    }
    if (stderr) {
        console.error('stderr:', stderr);
        return;
    }
    console.log(stdout);
});

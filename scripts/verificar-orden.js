/**
 * Script para verificar órdenes en la base de datos
 * Uso: node scripts/verificar-orden.js
 */

const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

async function verificarOrden() {
    const SQL = await initSqlJs();
    const dbPath = path.join(__dirname, '../database/database.sqlite');

    console.log('\n=== VERIFICADOR DE ÓRDENES - Sistema Río Verde ===\n');
    console.log('Buscando base de datos en:', dbPath);

    if (!fs.existsSync(dbPath)) {
        console.log('❌ Base de datos no encontrada');
        console.log('Ejecuta: npm start para crear la base de datos\n');
        return;
    }

    const fileBuffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(fileBuffer);

    console.log('✅ Base de datos cargada correctamente\n');

    // Listar todas las órdenes
    console.log('═══════════════════════════════════════════════════════\n');
    console.log('         TODAS LAS ÓRDENES EN LA BASE DE DATOS');
    console.log('\n═══════════════════════════════════════════════════════\n');

    const todas = db.exec(`
        SELECT
            numero_orden,
            fecha_orden,
            campania,
            tecnico,
            estado,
            area_total,
            created_at
        FROM ordenes
        ORDER BY created_at DESC
    `);

    if (todas.length > 0 && todas[0].values.length > 0) {
        console.log('Total de órdenes encontradas:', todas[0].values.length);
        console.log('');

        todas[0].values.forEach((row, i) => {
            console.log(`┌─ ORDEN ${i + 1} ─────────────────────────────────────`);
            console.log(`│ Número: ${row[0]}`);
            console.log(`│ Fecha: ${row[1]}`);
            console.log(`│ Campaña: ${row[2]}`);
            console.log(`│ Técnico: ${row[3] || 'No especificado'}`);
            console.log(`│ Estado: ${row[4]}`);
            console.log(`│ Área Total: ${row[5]} ha`);
            console.log(`│ Creada: ${row[6]}`);
            console.log(`└──────────────────────────────────────────────────\n`);
        });

        // Buscar orden específica VER26/27-OA-001
        const ordenBuscada = todas[0].values.find(row => row[0] === 'VER26/27-OA-001');
        if (ordenBuscada) {
            console.log('✅ ORDEN VER26/27-OA-001 ENCONTRADA');
            console.log('   Esta orden debería aparecer en la pestaña "Ordenes Creadas"\n');
        } else {
            console.log('⚠️  ORDEN VER26/27-OA-001 NO ENCONTRADA');
            console.log('   Verifica el número exacto de la orden\n');
        }

    } else {
        console.log('⚠️  No hay órdenes en la base de datos');
        console.log('');
        console.log('Sugerencias:');
        console.log('1. Inicia el servidor: npm start');
        console.log('2. Accede a: http://localhost:3000');
        console.log('3. Crea una nueva orden desde la interfaz web\n');
    }

    db.close();
}

verificarOrden().catch(err => {
    console.error('\n❌ Error:', err.message);
    console.error('');
});

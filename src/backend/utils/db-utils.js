/**
 * UTILIDADES DE BASE DE DATOS - ORDENES DE APLICACION
 *
 * Ejecutar con: node db-utils.js [comando] [opciones]
 *
 * COMANDOS DISPONIBLES:
 *   reset-contador [campania]  - Resetea el contador de ordenes
 *   listar-ordenes             - Lista todas las ordenes
 *   eliminar-orden [id]        - Elimina una orden por ID
 *   eliminar-todas             - Elimina TODAS las ordenes (peligroso)
 *   ver-contadores             - Muestra los contadores actuales
 *   backup                     - Crea backup de la base de datos
 *
 * EJEMPLOS:
 *   node db-utils.js reset-contador VER25_26
 *   node db-utils.js reset-contador INV26
 *   node db-utils.js reset-contador --all
 *   node db-utils.js listar-ordenes
 *   node db-utils.js eliminar-orden 5
 *   node db-utils.js eliminar-todas
 *   node db-utils.js ver-contadores
 *   node db-utils.js backup
 */

const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const dbPath = path.join(__dirname, 'database.sqlite');

async function main() {
    const args = process.argv.slice(2);
    const comando = args[0];
    const opcion = args[1];

    if (!comando) {
        mostrarAyuda();
        return;
    }

    // Cargar base de datos
    const SQL = await initSqlJs();
    let db;

    try {
        if (fs.existsSync(dbPath)) {
            const fileBuffer = fs.readFileSync(dbPath);
            db = new SQL.Database(fileBuffer);
        } else {
            console.log('❌ No se encontro la base de datos en:', dbPath);
            return;
        }
    } catch (error) {
        console.log('❌ Error cargando base de datos:', error.message);
        return;
    }

    // Ejecutar comando
    switch (comando) {
        case 'reset-contador':
            resetContador(db, opcion);
            break;
        case 'listar-ordenes':
            listarOrdenes(db);
            break;
        case 'eliminar-orden':
            eliminarOrden(db, opcion);
            break;
        case 'eliminar-todas':
            eliminarTodas(db);
            break;
        case 'ver-contadores':
            verContadores(db);
            break;
        case 'backup':
            crearBackup(db);
            break;
        default:
            console.log('❌ Comando no reconocido:', comando);
            mostrarAyuda();
    }

    // Guardar cambios
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);

    db.close();
}

function mostrarAyuda() {
    console.log(`
╔════════════════════════════════════════════════════════════╗
║          UTILIDADES DE BASE DE DATOS                       ║
╠════════════════════════════════════════════════════════════╣
║  COMANDOS:                                                 ║
║                                                            ║
║  reset-contador [clave]  Resetea contador de ordenes       ║
║    Ejemplos:                                               ║
║      node db-utils.js reset-contador VER25_26              ║
║      node db-utils.js reset-contador INV26                 ║
║      node db-utils.js reset-contador --all                 ║
║                                                            ║
║  listar-ordenes          Lista todas las ordenes           ║
║                                                            ║
║  eliminar-orden [id]     Elimina orden por ID              ║
║    Ejemplo: node db-utils.js eliminar-orden 5              ║
║                                                            ║
║  eliminar-todas          Elimina TODAS las ordenes         ║
║                                                            ║
║  ver-contadores          Muestra contadores actuales       ║
║                                                            ║
║  backup                  Crea backup de la BD              ║
╚════════════════════════════════════════════════════════════╝
    `);
}

function resetContador(db, clave) {
    if (!clave) {
        console.log('❌ Debe especificar la clave del contador');
        console.log('   Ejemplo: node db-utils.js reset-contador VER25_26');
        console.log('   Use --all para resetear todos');
        verContadores(db);
        return;
    }

    if (clave === '--all') {
        db.run("DELETE FROM contadores_ordenes");
        console.log('✅ Todos los contadores han sido eliminados');
    } else {
        db.run("DELETE FROM contadores_ordenes WHERE clave_campania = ?", [clave]);
        console.log(`✅ Contador "${clave}" reseteado a 0`);
    }

    verContadores(db);
}

function listarOrdenes(db) {
    const result = db.exec("SELECT id, numero_orden, fecha_orden, campania, tecnico, area_total, estado FROM ordenes ORDER BY id DESC");

    if (result.length === 0 || result[0].values.length === 0) {
        console.log('📋 No hay ordenes en la base de datos');
        return;
    }

    console.log('\n╔════════════════════════════════════════════════════════════════════════════╗');
    console.log('║                           ORDENES EN BASE DE DATOS                         ║');
    console.log('╠════════════════════════════════════════════════════════════════════════════╣');
    console.log('║  ID  │ NUMERO ORDEN      │ FECHA      │ CAMPAÑA  │ TECNICO    │ AREA (ha) ║');
    console.log('╠════════════════════════════════════════════════════════════════════════════╣');

    result[0].values.forEach(row => {
        const [id, numero, fecha, campania, tecnico, area, estado] = row;
        const idStr = String(id).padStart(4);
        const numStr = (numero || 'N/A').padEnd(17).slice(0, 17);
        const fechaStr = (fecha || 'N/A').padEnd(10).slice(0, 10);
        const campStr = (campania || 'N/A').padEnd(8).slice(0, 8);
        const tecStr = (tecnico || 'N/A').padEnd(10).slice(0, 10);
        const areaStr = (area ? area.toFixed(2) : '0.00').padStart(9);
        console.log(`║ ${idStr} │ ${numStr} │ ${fechaStr} │ ${campStr} │ ${tecStr} │ ${areaStr} ║`);
    });

    console.log('╚════════════════════════════════════════════════════════════════════════════╝');
    console.log(`Total: ${result[0].values.length} orden(es)\n`);
}

function eliminarOrden(db, id) {
    if (!id) {
        console.log('❌ Debe especificar el ID de la orden a eliminar');
        console.log('   Use: node db-utils.js listar-ordenes  para ver IDs');
        return;
    }

    const ordenId = parseInt(id);

    // Verificar que existe
    const check = db.exec("SELECT numero_orden FROM ordenes WHERE id = ?", [ordenId]);
    if (check.length === 0 || check[0].values.length === 0) {
        console.log(`❌ No existe orden con ID: ${ordenId}`);
        return;
    }

    const numeroOrden = check[0].values[0][0];

    // Eliminar registros relacionados
    db.run("DELETE FROM orden_lotes WHERE orden_id = ?", [ordenId]);
    db.run("DELETE FROM orden_operadores WHERE orden_id = ?", [ordenId]);
    db.run("DELETE FROM orden_productos WHERE orden_id = ?", [ordenId]);
    db.run("DELETE FROM ordenes WHERE id = ?", [ordenId]);

    console.log(`✅ Orden eliminada: ${numeroOrden} (ID: ${ordenId})`);
}

function eliminarTodas(db) {
    console.log('\n⚠️  ADVERTENCIA: Esto eliminara TODAS las ordenes de la base de datos');
    console.log('   Esta accion NO se puede deshacer.\n');

    // En un script real, aqui pedirias confirmacion
    // Por seguridad, requerimos un flag adicional
    const args = process.argv.slice(2);
    if (!args.includes('--confirmar')) {
        console.log('   Para confirmar, ejecute:');
        console.log('   node db-utils.js eliminar-todas --confirmar\n');
        return;
    }

    db.run("DELETE FROM orden_lotes");
    db.run("DELETE FROM orden_operadores");
    db.run("DELETE FROM orden_productos");
    db.run("DELETE FROM ordenes");
    db.run("DELETE FROM contadores_ordenes");

    console.log('✅ Todas las ordenes y contadores han sido eliminados');
}

function verContadores(db) {
    const result = db.exec("SELECT clave_campania, contador FROM contadores_ordenes ORDER BY clave_campania");

    console.log('\n╔════════════════════════════════════════╗');
    console.log('║       CONTADORES DE ORDENES            ║');
    console.log('╠════════════════════════════════════════╣');

    if (result.length === 0 || result[0].values.length === 0) {
        console.log('║  (No hay contadores registrados)       ║');
    } else {
        console.log('║  CLAVE          │ CONTADOR             ║');
        console.log('╠════════════════════════════════════════╣');
        result[0].values.forEach(row => {
            const [clave, contador] = row;
            const claveStr = clave.padEnd(15);
            const contStr = String(contador).padStart(5);
            console.log(`║  ${claveStr} │ ${contStr}                ║`);
        });
    }

    console.log('╚════════════════════════════════════════╝\n');
}

function crearBackup(db) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const backupPath = path.join(__dirname, `backup_${timestamp}.sqlite`);

    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(backupPath, buffer);

    console.log(`✅ Backup creado: ${backupPath}`);
}

// Ejecutar
main().catch(err => {
    console.error('❌ Error:', err.message);
});

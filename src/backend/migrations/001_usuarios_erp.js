/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MIGRACIÓN 001: SISTEMA DE USUARIOS ERP - LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Actualiza la tabla de usuarios para soportar el nuevo sistema de roles ERP:
 * - gerente (Ricardo): Aprueba OA, gestiona inventario
 * - tecnico (Franklin): Crea OA, DEV, DA
 * - administrativa (Mayerly): Crea NS, aprueba DEV
 *
 * Cambios:
 * - Añade columnas: email, ultimo_acceso, updated_at, activo
 * - Crea usuarios por defecto del sistema ERP
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const bcrypt = require('bcryptjs');
const { ROLES, USUARIOS_DEFAULT } = require('../config/roles');

/**
 * Ejecuta la migración
 * @param {Object} db - Instancia de la base de datos sql.js
 * @param {Function} saveDatabase - Función para persistir la base de datos
 */
async function up(db, saveDatabase) {
    console.log('\n═══════════════════════════════════════════════');
    console.log('  MIGRACIÓN 001: Sistema de Usuarios ERP');
    console.log('═══════════════════════════════════════════════\n');

    try {
        // ═══════════════════════════════════════════════════════════════════
        // 1. VERIFICAR Y AÑADIR COLUMNAS FALTANTES
        // ═══════════════════════════════════════════════════════════════════

        console.log('  [1/3] Verificando estructura de tabla usuarios...');

        // Obtener columnas actuales
        const tableInfo = db.exec("PRAGMA table_info(usuarios)");
        const columnasActuales = tableInfo.length > 0
            ? tableInfo[0].values.map(row => row[1])
            : [];

        // Columnas requeridas
        const columnasRequeridas = [
            { nombre: 'email', tipo: 'TEXT' },
            { nombre: 'ultimo_acceso', tipo: 'DATETIME' },
            { nombre: 'updated_at', tipo: 'DATETIME' },
            { nombre: 'activo', tipo: 'INTEGER DEFAULT 1' }
        ];

        for (const columna of columnasRequeridas) {
            if (!columnasActuales.includes(columna.nombre)) {
                db.run(`ALTER TABLE usuarios ADD COLUMN ${columna.nombre} ${columna.tipo}`);
                console.log(`        ✓ Columna '${columna.nombre}' añadida`);
            } else {
                console.log(`        ⚠️  Columna '${columna.nombre}' ya existe`);
            }
        }

        // ═══════════════════════════════════════════════════════════════════
        // 2. CREAR USUARIOS POR DEFECTO DEL SISTEMA ERP
        // ═══════════════════════════════════════════════════════════════════

        console.log('\n  [2/3] Creando usuarios del sistema ERP...\n');

        let creados = 0;
        let existentes = 0;

        for (const userData of USUARIOS_DEFAULT) {
            const result = db.exec(
                "SELECT id FROM usuarios WHERE username = ?",
                [userData.username]
            );

            if (result.length === 0 || result[0].values.length === 0) {
                const passwordHash = bcrypt.hashSync(userData.password, 10);
                const ahora = new Date().toISOString();

                db.run(`
                    INSERT INTO usuarios
                    (username, password, nombre_completo, email, rol, activo, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    userData.username,
                    passwordHash,
                    userData.nombre_completo,
                    userData.email,
                    userData.rol,
                    1,
                    ahora,
                    ahora
                ]);

                console.log(`        ✅ Usuario "${userData.username}" creado`);
                console.log(`           Rol: ${userData.rol}`);
                console.log(`           ${userData.descripcion}\n`);
                creados++;
            } else {
                // Actualizar rol si es diferente
                db.run(
                    "UPDATE usuarios SET rol = ?, updated_at = ? WHERE username = ?",
                    [userData.rol, new Date().toISOString(), userData.username]
                );
                console.log(`        ⚠️  Usuario "${userData.username}" ya existe (rol actualizado)`);
                existentes++;
            }
        }

        // ═══════════════════════════════════════════════════════════════════
        // 3. ACTUALIZAR USUARIO EXISTENTE (franklin -> tecnico)
        // ═══════════════════════════════════════════════════════════════════

        console.log('\n  [3/3] Actualizando roles de usuarios existentes...\n');

        // Si franklin existía como 'admin', actualizarlo a 'tecnico'
        const franklinResult = db.exec(
            "SELECT id, rol FROM usuarios WHERE username = 'franklin'"
        );

        if (franklinResult.length > 0 && franklinResult[0].values.length > 0) {
            const rolActual = franklinResult[0].values[0][1];
            if (rolActual === 'admin') {
                db.run(
                    "UPDATE usuarios SET rol = ?, updated_at = ? WHERE username = 'franklin'",
                    [ROLES.TECNICO, new Date().toISOString()]
                );
                console.log(`        ✓ Usuario "franklin" actualizado: admin → ${ROLES.TECNICO}`);
            }
        }

        // Guardar cambios
        saveDatabase();

        console.log('\n═══════════════════════════════════════════════');
        console.log(`  Migración completada`);
        console.log(`  - Usuarios creados: ${creados}`);
        console.log(`  - Usuarios existentes: ${existentes}`);
        console.log('═══════════════════════════════════════════════\n');

        return { success: true, creados, existentes };

    } catch (error) {
        console.error('❌ Error en migración:', error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Revierte la migración (no implementado - solo para referencia)
 */
async function down(db, saveDatabase) {
    console.log('⚠️  La reversión de esta migración no está implementada');
    console.log('   Los usuarios creados permanecerán en la base de datos');
    return { success: false, error: 'No implementado' };
}

module.exports = { up, down };

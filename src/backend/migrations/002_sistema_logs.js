/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MIGRACIÓN 002: SISTEMA DE LOGS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Crea la tabla de logs del sistema para auditoría y monitoreo:
 * - Registro de acciones de usuarios
 * - Logs de errores del sistema
 * - Historial de cambios en datos críticos
 *
 * @version 1.0.0
 * @date 2026-02-05
 */

/**
 * Ejecuta la migración
 * @param {Object} db - Instancia de la base de datos sql.js
 * @param {Function} saveDatabase - Función para persistir la base de datos
 */
async function up(db, saveDatabase) {
    console.log('\n═══════════════════════════════════════════════');
    console.log('  MIGRACIÓN 002: Sistema de Logs');
    console.log('═══════════════════════════════════════════════\n');

    try {
        // ═══════════════════════════════════════════════════════════════════
        // 1. CREAR TABLA DE LOGS DEL SISTEMA
        // ═══════════════════════════════════════════════════════════════════

        console.log('  [1/2] Creando tabla sistema_logs...');

        db.run(`
            CREATE TABLE IF NOT EXISTS sistema_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tipo VARCHAR(50) NOT NULL,
                nivel VARCHAR(20) NOT NULL DEFAULT 'info',
                usuario_id INTEGER,
                usuario_nombre VARCHAR(100),
                accion VARCHAR(100) NOT NULL,
                modulo VARCHAR(50),
                entidad VARCHAR(50),
                entidad_id INTEGER,
                descripcion TEXT,
                datos_anteriores TEXT,
                datos_nuevos TEXT,
                ip_address VARCHAR(45),
                user_agent TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
            )
        `);
        console.log('        ✓ Tabla sistema_logs creada');

        // Crear índices para búsquedas rápidas
        db.run(`CREATE INDEX IF NOT EXISTS idx_logs_tipo ON sistema_logs(tipo)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_logs_nivel ON sistema_logs(nivel)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_logs_usuario ON sistema_logs(usuario_id)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_logs_fecha ON sistema_logs(created_at)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_logs_modulo ON sistema_logs(modulo)`);
        console.log('        ✓ Índices creados');

        // ═══════════════════════════════════════════════════════════════════
        // 2. CREAR TABLA DE SESIONES DE USUARIO
        // ═══════════════════════════════════════════════════════════════════

        console.log('\n  [2/2] Creando tabla sesiones_usuario...');

        db.run(`
            CREATE TABLE IF NOT EXISTS sesiones_usuario (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                usuario_id INTEGER NOT NULL,
                token_hash VARCHAR(255),
                ip_address VARCHAR(45),
                user_agent TEXT,
                inicio_sesion DATETIME DEFAULT CURRENT_TIMESTAMP,
                ultimo_acceso DATETIME DEFAULT CURRENT_TIMESTAMP,
                fin_sesion DATETIME,
                activa INTEGER DEFAULT 1,
                FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
            )
        `);
        console.log('        ✓ Tabla sesiones_usuario creada');

        // Crear índices
        db.run(`CREATE INDEX IF NOT EXISTS idx_sesiones_usuario ON sesiones_usuario(usuario_id)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_sesiones_activa ON sesiones_usuario(activa)`);
        console.log('        ✓ Índices creados');

        // Guardar cambios
        saveDatabase();

        console.log('\n═══════════════════════════════════════════════');
        console.log('  Migración 002 completada exitosamente');
        console.log('  - Tabla sistema_logs creada');
        console.log('  - Tabla sesiones_usuario creada');
        console.log('═══════════════════════════════════════════════\n');

        return { success: true };

    } catch (error) {
        console.error('❌ Error en migración:', error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Revierte la migración
 */
async function down(db, saveDatabase) {
    console.log('⚠️  Revirtiendo migración 002...');

    try {
        db.run('DROP TABLE IF EXISTS sesiones_usuario');
        db.run('DROP TABLE IF EXISTS sistema_logs');
        saveDatabase();

        console.log('✓ Tablas eliminadas');
        return { success: true };
    } catch (error) {
        console.error('❌ Error al revertir:', error.message);
        return { success: false, error: error.message };
    }
}

module.exports = { up, down };

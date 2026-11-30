/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS DE ADMINISTRACIÓN DEL SISTEMA - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints para administración del sistema (solo SYSADMIN):
 * - Logs del sistema
 * - Sesiones activas
 * - Configuración
 *
 * @version 1.0.0
 * @date 2026-02-05
 */

const express = require('express');
const db = require('../config/database');
const { ROLES, tienePermiso, PERMISOS } = require('../config/roles');

/**
 * Middleware: requireSysAdmin
 * Verifica que el usuario tenga rol sysadmin
 */
function requireSysAdmin(req, res, next) {
    if (!req.session || !req.session.userId) {
        return res.status(401).json({ error: 'No autorizado' });
    }

    if (req.session.rol !== ROLES.SYSADMIN) {
        return res.status(403).json({ error: 'Acceso denegado. Solo administradores del sistema.' });
    }

    next();
}

/**
 * Crea las rutas de administración del sistema
 */
function createSistemaRoutes() {
    const router = express.Router();

    // Todas las rutas requieren autenticación y rol SYSADMIN
    router.use(requireSysAdmin);

    // ═══════════════════════════════════════════════════════════════════════════
    // LOGS DEL SISTEMA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/sistema/logs
     * Obtiene los logs del sistema
     */
    router.get('/logs', async (req, res) => {
        try {
            const { limite = 100, offset = 0, nivel, modulo, usuario } = req.query;

            let query = `
                SELECT * FROM sistema_logs
                WHERE 1=1
            `;
            const params = [];
            let paramIndex = 1;

            if (nivel) {
                query += ` AND nivel = $${paramIndex++}`;
                params.push(nivel);
            }

            if (modulo) {
                query += ` AND modulo = $${paramIndex++}`;
                params.push(modulo);
            }

            if (usuario) {
                query += ` AND usuario_id = $${paramIndex++}`;
                params.push(parseInt(usuario));
            }

            query += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex}`;
            params.push(parseInt(limite), parseInt(offset));

            const result = await db.query(query, params);

            res.json({
                success: true,
                data: result.rows,
                total: result.rowCount
            });
        } catch (error) {
            console.error('Error al obtener logs:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    /**
     * POST /api/sistema/logs
     * Registra un nuevo log (uso interno)
     */
    router.post('/logs', async (req, res) => {
        try {
            const {
                tipo,
                nivel = 'info',
                accion,
                modulo,
                entidad,
                entidad_id,
                descripcion,
                datos_anteriores,
                datos_nuevos
            } = req.body;

            const result = await db.query(`
                INSERT INTO sistema_logs
                (tipo, nivel, usuario_id, usuario_nombre, accion, modulo, entidad, entidad_id, descripcion, datos_anteriores, datos_nuevos, ip_address)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                RETURNING id
            `, [
                tipo,
                nivel,
                req.session.userId,
                req.session.username,
                accion,
                modulo,
                entidad,
                entidad_id,
                descripcion,
                datos_anteriores ? JSON.stringify(datos_anteriores) : null,
                datos_nuevos ? JSON.stringify(datos_nuevos) : null,
                req.ip
            ]);

            res.json({ success: true, id: result.rows[0].id });
        } catch (error) {
            console.error('Error al registrar log:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    /**
     * DELETE /api/sistema/logs
     * Limpia logs antiguos (mayores a X días)
     */
    router.delete('/logs', async (req, res) => {
        try {
            const { dias = 30 } = req.query;

            const result = await db.query(`
                DELETE FROM sistema_logs
                WHERE created_at < NOW() - INTERVAL '${parseInt(dias)} days'
            `);

            // Registrar la acción
            await registrarLog(req, 'LIMPIAR_LOGS', 'sistema', `Eliminados logs de más de ${dias} días`);

            res.json({
                success: true,
                eliminados: result.rowCount
            });
        } catch (error) {
            console.error('Error al limpiar logs:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    // ═══════════════════════════════════════════════════════════════════════════
    // SESIONES ACTIVAS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/sistema/sesiones
     * Obtiene las sesiones activas
     */
    router.get('/sesiones', async (req, res) => {
        try {
            const result = await db.query(`
                SELECT s.*, u.username, u.nombre_completo
                FROM sesiones_usuario s
                JOIN usuarios u ON s.usuario_id = u.id
                WHERE s.activa = TRUE
                ORDER BY s.ultimo_acceso DESC
            `);

            res.json({
                success: true,
                data: result.rows.map(s => ({
                    id: s.id,
                    usuario_id: s.usuario_id,
                    username: s.username,
                    nombre_completo: s.nombre_completo,
                    ip_address: s.ip_address,
                    inicio_sesion: s.inicio_sesion,
                    ultimo_acceso: s.ultimo_acceso
                }))
            });
        } catch (error) {
            console.error('Error al obtener sesiones:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    /**
     * POST /api/sistema/sesiones/:id/cerrar
     * Cierra una sesión específica
     */
    router.post('/sesiones/:id/cerrar', async (req, res) => {
        try {
            const { id } = req.params;

            await db.query(`
                UPDATE sesiones_usuario
                SET activa = FALSE, fin_sesion = NOW()
                WHERE id = $1
            `, [id]);

            // Registrar la acción
            await registrarLog(req, 'CERRAR_SESION', 'sistema', `Sesión ${id} cerrada por administrador`);

            res.json({ success: true, message: 'Sesión cerrada' });
        } catch (error) {
            console.error('Error al cerrar sesión:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    // ═══════════════════════════════════════════════════════════════════════════
    // ESTADÍSTICAS DEL SISTEMA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/sistema/estadisticas
     * Obtiene estadísticas generales del sistema
     */
    router.get('/estadisticas', async (req, res) => {
        try {
            // Contar usuarios por rol
            const usuariosResult = await db.query(`
                SELECT rol, COUNT(*) as cantidad
                FROM usuarios
                WHERE activo = TRUE
                GROUP BY rol
            `);

            // Contar logs por nivel (últimas 24h)
            const logsResult = await db.query(`
                SELECT nivel, COUNT(*) as cantidad
                FROM sistema_logs
                WHERE created_at > NOW() - INTERVAL '24 hours'
                GROUP BY nivel
            `);

            // Sesiones activas
            const sesionesResult = await db.query(`
                SELECT COUNT(*) as total FROM sesiones_usuario WHERE activa = TRUE
            `);

            res.json({
                success: true,
                data: {
                    usuariosPorRol: usuariosResult.rows,
                    logsPorNivel: logsResult.rows,
                    sesionesActivas: parseInt(sesionesResult.rows[0].total)
                }
            });
        } catch (error) {
            console.error('Error al obtener estadísticas:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    });

    return router;
}

/**
 * Función auxiliar para registrar logs
 */
async function registrarLog(req, accion, modulo, descripcion, nivel = 'info') {
    try {
        await db.query(`
            INSERT INTO sistema_logs
            (tipo, nivel, usuario_id, usuario_nombre, accion, modulo, descripcion, ip_address)
            VALUES ('admin', $1, $2, $3, $4, $5, $6, $7)
        `, [nivel, req.session.userId, req.session.username, accion, modulo, descripcion, req.ip]);
    } catch (error) {
        console.error('Error al registrar log:', error);
    }
}

module.exports = createSistemaRoutes;

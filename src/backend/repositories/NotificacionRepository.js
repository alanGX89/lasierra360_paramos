/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: NOTIFICACIONES - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const { query } = require('../config/database');

class NotificacionRepository {
    /**
     * Guarda una notificacion en la base de datos
     * @param {Object} data 
     */
    async guardar(data) {
        const result = await query(`
            INSERT INTO notificaciones (usuario_id, rol, titulo, mensaje, tipo, data)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [
            data.usuario_id || null,
            data.rol || null,
            data.titulo,
            data.mensaje,
            data.tipo || 'info',
            data.data ? JSON.stringify(data.data) : null
        ]);
        return result.rows[0];
    }

    /**
     * Obtiene notificaciones para un usuario y su rol
     * @param {number} usuarioId 
     * @param {string} rol 
     * @param {number} limite 
     */
    async obtenerParaUsuario(usuarioId, rol, limite = 20) {
        const result = await query(`
            SELECT * FROM notificaciones
            WHERE usuario_id = $1 OR rol = $2
            ORDER BY created_at DESC
            LIMIT $3
        `, [usuarioId, rol, limite]);
        return result.rows;
    }

    /**
     * Cuenta notificaciones no leidas para un usuario
     * @param {number} usuarioId 
     * @param {string} rol 
     */
    async contarNoLeidas(usuarioId, rol) {
        const result = await query(`
            SELECT COUNT(*) as total FROM notificaciones
            WHERE (usuario_id = $1 OR rol = $2) AND leida = FALSE
        `, [usuarioId, rol]);
        return parseInt(result.rows[0].total);
    }

    /**
     * Marca todas las notificaciones de un usuario como leidas
     * @param {number} usuarioId 
     * @param {string} rol 
     */
    async marcarComoLeidas(usuarioId, rol) {
        await query(`
            UPDATE notificaciones SET leida = TRUE
            WHERE (usuario_id = $1 OR rol = $2) AND leida = FALSE
        `, [usuarioId, rol]);
        return true;
    }

    /**
     * Marca una notificacion especifica como leida
     * @param {number} id 
     */
    async marcarUnaLeida(id) {
        await query('UPDATE notificaciones SET leida = TRUE WHERE id = $1', [id]);
        return true;
    }

    /**
     * Elimina notificaciones antiguas (limpieza)
     * @param {number} dias 
     */
    async limpiarAntiguas(dias = 30) {
        await query("DELETE FROM notificaciones WHERE created_at < NOW() - INTERVAL '$1 days'", [dias]);
    }
}

module.exports = new NotificacionRepository();

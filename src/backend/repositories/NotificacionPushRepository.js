const BaseRepository = require('./BaseRepository');

class NotificacionPushRepository extends BaseRepository {
    constructor() {
        super('push_suscripciones', null);
    }

    async guardarSuscripcion(usuarioId, suscripcionJson, dispositivoInfo = '') {
        const query = `
            INSERT INTO push_suscripciones (usuario_id, suscripcion_json, dispositivo_info)
            VALUES ($1, $2, $3)
            RETURNING *;
        `;
        const result = await this.db.query(query, [usuarioId, suscripcionJson, dispositivoInfo]);
        return result.rows[0];
    }

    async obtenerSuscripcionesPorUsuario(usuarioId) {
        const query = `
            SELECT * FROM push_suscripciones WHERE usuario_id = $1
        `;
        const result = await this.db.query(query, [usuarioId]);
        return result.rows;
    }

    async eliminarSuscripcion(id) {
        return this.delete(id);
    }

    // Opcional: Para notificar a todos los usuarios de un rol (ej. todos los gerentes)
    async obtenerSuscripcionesPorRol(rol) {
        const query = `
            SELECT ps.* 
            FROM push_suscripciones ps
            JOIN usuarios u ON ps.usuario_id = u.id
            WHERE u.rol = $1 AND u.activo = true
        `;
        const result = await this.db.query(query, [rol]);
        return result.rows;
    }
}

module.exports = new NotificacionPushRepository();

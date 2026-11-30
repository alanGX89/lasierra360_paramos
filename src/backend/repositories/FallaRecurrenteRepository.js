/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: FALLA RECURRENTE - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja el acceso a datos del catálogo de fallas recurrentes (CRUD).
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const BaseRepository = require('./BaseRepository');
const { FallaRecurrente } = require('../models/FallaRecurrente');

class FallaRecurrenteRepository extends BaseRepository {
    constructor() {
        super('fallas_recurrentes');
    }

    /**
     * Obtiene todas las fallas registradas
     */
    async obtenerTodas() {
        const query = `
            SELECT * FROM fallas_recurrentes
            ORDER BY id ASC
        `;
        const result = await this.db.query(query);
        return result.rows.map(row => FallaRecurrente.fromDatabase(row));
    }

    /**
     * Obtiene por Id
     */
    async obtenerPorId(id) {
        const query = `
            SELECT * FROM fallas_recurrentes WHERE id = $1
        `;
        const result = await this.db.query(query, [id]);
        return FallaRecurrente.fromDatabase(result.rows[0]);
    }

    /**
     * Crea una falla recurrente
     */
    async crear(falla) {
        const query = `
            INSERT INTO fallas_recurrentes 
            (nombre_falla, descripcion, gravedad)
            VALUES ($1, $2, $3)
            RETURNING *
        `;
        const values = [
            falla.nombre_falla,
            falla.descripcion,
            falla.gravedad
        ];

        const result = await this.db.query(query, values);
        return FallaRecurrente.fromDatabase(result.rows[0]);
    }

    /**
     * Actualiza una falla
     */
    async actualizar(id, falla) {
        const query = `
            UPDATE fallas_recurrentes
            SET nombre_falla = $1, descripcion = $2, gravedad = $3, updated_at = CURRENT_TIMESTAMP
            WHERE id = $4
            RETURNING *
        `;
        const values = [
            falla.nombre_falla,
            falla.descripcion,
            falla.gravedad,
            id
        ];

        const result = await this.db.query(query, values);
        return FallaRecurrente.fromDatabase(result.rows[0]);
    }

    /**
     * Elimina una falla recurrente
     */
    async eliminar(id) {
        const query = `DELETE FROM fallas_recurrentes WHERE id = $1 RETURNING id`;
        const result = await this.db.query(query, [id]);
        return result.rows.length > 0;
    }
}

module.exports = FallaRecurrenteRepository;

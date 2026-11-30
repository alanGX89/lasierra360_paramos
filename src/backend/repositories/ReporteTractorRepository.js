/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: REPORTE TRACTOR - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Capa de acceso a datos para la entidad ReporteTractor.
 *
 * @version 1.0.0
 * @date 2026-03-06
 */

const BaseRepository = require('./BaseRepository');
const { ReporteTractor } = require('../models/ReporteTractor');

class ReporteTractorRepository extends BaseRepository {
    constructor() {
        super('reportes_tractor', ReporteTractor);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los reportes, ordenados por fecha descendente
     * @returns {Promise<ReporteTractor[]>}
     */
    async obtenerTodos() {
        const query = `
            SELECT r.*, t.identificador as tractor_identificador, t.tipo_propiedad, f.nombre_falla as falla_nombre
            FROM reportes_tractor r
            JOIN tractores t ON r.tractor_id = t.id
            LEFT JOIN fallas_recurrentes f ON r.falla_recurrente_id = f.id
            ORDER BY r.created_at DESC
        `;
        const result = await this.db.query(query);
        return result.rows.map(row => ReporteTractor.fromDatabase(row));
    }

    /**
     * Obtiene los reportes de un usuario específico
     * @param {number} usuarioId - ID del usuario
     * @returns {Promise<ReporteTractor[]>}
     */
    async obtenerPorUsuario(usuarioId) {
        const query = `
            SELECT r.*, t.identificador as tractor_identificador, t.tipo_propiedad, f.nombre_falla as falla_nombre
            FROM reportes_tractor r
            JOIN tractores t ON r.tractor_id = t.id
            LEFT JOIN fallas_recurrentes f ON r.falla_recurrente_id = f.id
            WHERE r.usuario_id = $1
            ORDER BY r.created_at DESC
        `;
        const result = await this.db.query(query, [usuarioId]);
        return result.rows.map(row => ReporteTractor.fromDatabase(row));
    }

    /**
     * Obtiene un reporte por ID
     * @param {number} id - ID del reporte
     * @returns {Promise<ReporteTractor|null>}
     */
    async obtenerPorId(id) {
        return this.findById(id);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE ESCRITURA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un nuevo reporte
     * @param {ReporteTractor} reporte - Reporte a crear
     * @returns {Promise<ReporteTractor|null>}
     */
    async crear(reporte) {
        try {
            const data = {
                usuario_id: reporte.usuario_id,
                tractor_id: reporte.tractor_id,
                tractor_identificador: reporte.tractor_identificador,
                falla_recurrente_id: reporte.falla_recurrente_id || null,
                estado: reporte.estado,
                motivo: reporte.motivo,
                foto_url: reporte.foto_url
            };

            return await this.create(data);
        } catch (error) {
            console.error('Error al crear reporte de tractor:', error.message);
            return null;
        }
    }
}

module.exports = ReporteTractorRepository;

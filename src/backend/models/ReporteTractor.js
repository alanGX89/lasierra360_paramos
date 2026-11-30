/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: REPORTE TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa un reporte del estado de un tractor emitido por el Técnico.
 *
 * @version 1.0.0
 * @date 2026-03-06
 */

const ESTADOS_TRACTOR = {
    OPERATIVO: 'OPERATIVO',
    DETENIDO: 'DETENIDO',
    EN_REPARACION: 'EN_REPARACION'
};

class ReporteTractor {
    /**
     * Constructor del reporte
     * @param {Object} data - Datos del reporte
     */
    constructor(data = {}) {
        this.id = data.id || null;
        this.usuario_id = data.usuario_id ? parseInt(data.usuario_id) : null;
        this.tractor_id = data.tractor_id ? parseInt(data.tractor_id) : null;
        this.falla_recurrente_id = data.falla_recurrente_id ? parseInt(data.falla_recurrente_id) : null;
        this.estado = data.estado || ESTADOS_TRACTOR.OPERATIVO;
        this.motivo = data.motivo || '';

        // Joined fields (read-only)
        this.tractor_identificador = data.tractor_identificador || null;
        this.tipo_propiedad = data.tipo_propiedad || null;
        this.falla_nombre = data.falla_nombre || null;
        this.foto_url = data.foto_url || null;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE VALIDACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Valida los datos del reporte
     * @returns {Object} { valido: boolean, errores: string[] }
     */
    validar() {
        const errores = [];

        if (!this.usuario_id) {
            errores.push('El ID del usuario es requerido');
        }

        if (!this.tractor_id) {
            errores.push('El tractor es requerido');
        }

        if (!Object.values(ESTADOS_TRACTOR).includes(this.estado)) {
            errores.push(`Estado de tractor inválido: ${this.estado}`);
        }

        if (this.estado !== ESTADOS_TRACTOR.OPERATIVO && (!this.motivo || this.motivo.trim() === '')) {
            errores.push('El motivo es requerido si el tractor no está operativo');
        }

        return {
            valido: errores.length === 0,
            errores
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE SERIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Convierte a objeto plano
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            usuario_id: this.usuario_id,
            tractor_id: this.tractor_id,
            falla_recurrente_id: this.falla_recurrente_id,
            estado: this.estado,
            motivo: this.motivo,
            foto_url: this.foto_url,
            created_at: this.created_at,
            updated_at: this.updated_at,
            // Extra info from JOINs
            tractor_identificador: this.tractor_identificador,
            tipo_propiedad: this.tipo_propiedad,
            falla_nombre: this.falla_nombre
        };
    }

    /**
     * Convierte a objeto para base de datos
     * @returns {Object}
     */
    toDatabase() {
        return {
            id: this.id,
            usuario_id: this.usuario_id,
            tractor_id: this.tractor_id,
            falla_recurrente_id: this.falla_recurrente_id,
            estado: this.estado,
            motivo: this.motivo,
            foto_url: this.foto_url,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS ESTÁTICOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una instancia desde un registro de base de datos
     * @param {Object} row - Fila de la base de datos
     * @returns {ReporteTractor}
     */
    static fromDatabase(row) {
        if (!row) return null;

        return new ReporteTractor({
            id: row.id,
            usuario_id: row.usuario_id,
            tractor_id: row.tractor_id,
            falla_recurrente_id: row.falla_recurrente_id,
            estado: row.estado,
            motivo: row.motivo,
            foto_url: row.foto_url,
            created_at: row.created_at,
            updated_at: row.updated_at,
            tractor_identificador: row.tractor_identificador,
            tipo_propiedad: row.tipo_propiedad,
            falla_nombre: row.falla_nombre
        });
    }
}

module.exports = { ReporteTractor, ESTADOS_TRACTOR };

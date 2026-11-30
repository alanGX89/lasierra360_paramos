/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: FALLA RECURRENTE - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa una falla tipificada común en los tractores.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const GRAVEDAD_FALLA = {
    LEVE: 'LEVE',
    MEDIA: 'MEDIA',
    GRAVE: 'GRAVE'
};

class FallaRecurrente {
    constructor(data = {}) {
        this.id = data.id || null;
        this.nombre_falla = data.nombre_falla || '';
        this.descripcion = data.descripcion || '';
        this.gravedad = data.gravedad || GRAVEDAD_FALLA.MEDIA;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();
    }

    validar() {
        const errores = [];

        if (!this.nombre_falla || this.nombre_falla.trim() === '') {
            errores.push('El nombre de la falla es requerido');
        }

        if (!Object.values(GRAVEDAD_FALLA).includes(this.gravedad)) {
            errores.push(`Nivel de gravedad inválido: ${this.gravedad}`);
        }

        return {
            valido: errores.length === 0,
            errores
        };
    }

    toJSON() {
        return {
            id: this.id,
            nombre_falla: this.nombre_falla,
            descripcion: this.descripcion,
            gravedad: this.gravedad,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    static fromDatabase(row) {
        if (!row) return null;
        return new FallaRecurrente(row);
    }
}

module.exports = { FallaRecurrente, GRAVEDAD_FALLA };

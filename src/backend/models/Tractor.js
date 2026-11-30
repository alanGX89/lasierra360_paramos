/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa una unidad de tractor físico registrada en el sistema.
 * Puede ser PROPIO o ALQUILADO.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const TIPO_PROPIEDAD = {
    PROPIO: 'PROPIO',
    ALQUILADO: 'ALQUILADO'
};

const ESTADOS_GENERAL = {
    ACTIVO: 'ACTIVO',
    INACTIVO: 'INACTIVO',
    DE_BAJA: 'DE_BAJA'
};

class Tractor {
    constructor(data = {}) {
        this.id = data.id || null;
        this.identificador = data.identificador || '';
        this.marca = data.marca || '';
        this.modelo = data.modelo || '';
        this.tipo_propiedad = data.tipo_propiedad || TIPO_PROPIEDAD.PROPIO;
        this.proveedor = data.proveedor || '';
        this.foto_url = data.foto_url || null;
        this.estado_general = data.estado_general || ESTADOS_GENERAL.ACTIVO;
        this.choferes = Tractor.normalizarChoferes(data.choferes);
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();
    }

    validar() {
        const errores = [];

        if (!this.identificador || this.identificador.trim() === '') {
            errores.push('El identificador del tractor es requerido');
        }

        if (!Object.values(TIPO_PROPIEDAD).includes(this.tipo_propiedad)) {
            errores.push(`Tipo de propiedad inválido: ${this.tipo_propiedad}`);
        }

        if (this.tipo_propiedad === TIPO_PROPIEDAD.ALQUILADO && (!this.proveedor || this.proveedor.trim() === '')) {
            errores.push('El proveedor/dueño es requerido para tractores alquilados');
        }

        return {
            valido: errores.length === 0,
            errores
        };
    }

    toJSON() {
        return {
            id: this.id,
            identificador: this.identificador,
            marca: this.marca,
            modelo: this.modelo,
            tipo_propiedad: this.tipo_propiedad,
            proveedor: this.proveedor,
            foto_url: this.foto_url,
            estado_general: this.estado_general,
            choferes: this.choferes,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    /**
     * Lista de choferes sin repetidos. Acepta un arreglo, un JSON o el texto del
     * formulario (uno por línea o separados por coma).
     */
    static normalizarChoferes(valor) {
        let lista = valor;
        if (typeof lista === 'string') {
            const t = lista.trim();
            try { lista = t.startsWith('[') ? JSON.parse(t) : t.split(/[\n,;]+/); } catch (_) { lista = t.split(/[\n,;]+/); }
        }
        if (!Array.isArray(lista)) return [];
        const vistos = new Set();
        return lista
            .map(n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 120))
            .filter(n => n && !vistos.has(n.toLowerCase()) && vistos.add(n.toLowerCase()));
    }

    static fromDatabase(row) {
        if (!row) return null;
        return new Tractor(row);
    }
}

module.exports = { Tractor, TIPO_PROPIEDAD, ESTADOS_GENERAL };

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: NOTA DE SALIDA (NS) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa una Nota de Salida de productos del inventario.
 *
 * Flujo:
 * 1. OA es APROBADA por Ricardo
 * 2. Mayerly (administrativa) CREA NS basada en la OA
 * 3. Franklin (técnico) RECIBE los productos
 * 4. Mayerly marca NS como ENTREGADA
 *
 * Estados: pendiente, despachada, entregada, cancelada
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const ESTADOS_NS = {
    PENDIENTE: 'pendiente',
    DESPACHADA: 'despachada',
    ENTREGADA: 'entregada',
    CANCELADA: 'cancelada'
};

class NotaSalida {
    /**
     * Constructor de la nota de salida
     * @param {Object} data - Datos de la nota
     */
    constructor(data = {}) {
        this.id = data.id || null;
        this.numero_ns = data.numero_ns || '';
        this.orden_aplicacion_id = data.orden_aplicacion_id || null;
        this.numero_oa = data.numero_oa || '';
        this.fecha_emision = data.fecha_emision || new Date().toISOString().split('T')[0];
        this.fecha_despacho = data.fecha_despacho || null;
        this.fecha_entrega = data.fecha_entrega || null;
        this.despachado_por = data.despachado_por || '';
        this.despachado_por_id = data.despachado_por_id || null;
        this.recibido_por = data.recibido_por || '';
        this.recibido_por_id = data.recibido_por_id || null;
        this.observaciones = data.observaciones || '';
        this.firma_despacho = data.firma_despacho || null;
        this.firma_recepcion = data.firma_recepcion || null;
        this.estado = data.estado || ESTADOS_NS.PENDIENTE;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();

        // Relaciones
        this.items = data.items || []; // Productos a despachar
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GETTERS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    get estaPendiente() {
        return this.estado === ESTADOS_NS.PENDIENTE;
    }

    get estaDespachada() {
        return this.estado === ESTADOS_NS.DESPACHADA;
    }

    get estaEntregada() {
        return this.estado === ESTADOS_NS.ENTREGADA;
    }

    get estaCancelada() {
        return this.estado === ESTADOS_NS.CANCELADA;
    }

    get puedeSerDespachada() {
        return this.estado === ESTADOS_NS.PENDIENTE;
    }

    get puedeSerEntregada() {
        return this.estado === ESTADOS_NS.DESPACHADA;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Marca como despachada
     * @param {string} despachador - Nombre de quien despacha
     * @param {number} despachadorId - ID del despachador
     */
    despachar(despachador, despachadorId) {
        if (this.estado !== ESTADOS_NS.PENDIENTE) {
            throw new Error('Solo se pueden despachar notas pendientes');
        }
        this.estado = ESTADOS_NS.DESPACHADA;
        this.despachado_por = despachador;
        this.despachado_por_id = despachadorId;
        this.fecha_despacho = new Date().toISOString();
        this.updated_at = new Date().toISOString();
    }

    /**
     * Marca como entregada
     * @param {string} receptor - Nombre de quien recibe
     * @param {number} receptorId - ID del receptor
     */
    entregar(receptor, receptorId) {
        if (this.estado !== ESTADOS_NS.DESPACHADA) {
            throw new Error('Solo se pueden entregar notas despachadas');
        }
        this.estado = ESTADOS_NS.ENTREGADA;
        this.recibido_por = receptor;
        this.recibido_por_id = receptorId;
        this.fecha_entrega = new Date().toISOString();
        this.updated_at = new Date().toISOString();
    }

    /**
     * Cancela la nota de salida
     */
    cancelar() {
        if (this.estado === ESTADOS_NS.ENTREGADA) {
            throw new Error('No se pueden cancelar notas entregadas');
        }
        this.estado = ESTADOS_NS.CANCELADA;
        this.updated_at = new Date().toISOString();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE VALIDACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Valida los datos de la nota
     * @returns {Object} { valido: boolean, errores: string[] }
     */
    validar() {
        const errores = [];

        if (!this.orden_aplicacion_id) {
            errores.push('La orden de aplicación es requerida');
        }

        if (!this.fecha_emision) {
            errores.push('La fecha de emisión es requerida');
        }

        if (this.items.length === 0) {
            errores.push('Debe especificar al menos un producto');
        }

        return {
            valido: errores.length === 0,
            errores
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE SERIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    toJSON() {
        return {
            id: this.id,
            numero_ns: this.numero_ns,
            numeroNS: this.numero_ns,
            orden_aplicacion_id: this.orden_aplicacion_id,
            numero_oa: this.numero_oa,
            numeroOA: this.numero_oa,
            fecha_emision: this.fecha_emision,
            fechaEmision: this.fecha_emision,
            fecha_despacho: this.fecha_despacho,
            fechaDespacho: this.fecha_despacho,
            fecha_entrega: this.fecha_entrega,
            fechaEntrega: this.fecha_entrega,
            despachado_por: this.despachado_por,
            despachadoPor: this.despachado_por,
            recibido_por: this.recibido_por,
            recibidoPor: this.recibido_por,
            observaciones: this.observaciones,
            firma_despacho: this.firma_despacho,
            firma_recepcion: this.firma_recepcion,
            estado: this.estado,
            created_at: this.created_at,
            updated_at: this.updated_at,
            items: this.items,
            // Estados computados
            estaPendiente: this.estaPendiente,
            estaDespachada: this.estaDespachada,
            estaEntregada: this.estaEntregada,
            puedeSerDespachada: this.puedeSerDespachada,
            puedeSerEntregada: this.puedeSerEntregada
        };
    }

    toDatabase() {
        return {
            id: this.id,
            numero_ns: this.numero_ns,
            orden_aplicacion_id: this.orden_aplicacion_id,
            numero_oa: this.numero_oa,
            fecha_emision: this.fecha_emision,
            fecha_despacho: this.fecha_despacho,
            fecha_entrega: this.fecha_entrega,
            despachado_por: this.despachado_por,
            despachado_por_id: this.despachado_por_id,
            recibido_por: this.recibido_por,
            recibido_por_id: this.recibido_por_id,
            observaciones: this.observaciones,
            firma_despacho: this.firma_despacho,
            firma_recepcion: this.firma_recepcion,
            estado: this.estado,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    static fromDatabase(row) {
        if (!row) return null;
        return new NotaSalida(row);
    }

    static getEstados() {
        return ESTADOS_NS;
    }

    /**
     * Genera el próximo número de NS
     * @param {number} contador - Contador actual
     * @returns {string}
     */
    static generarNumeroNS(contador) {
        const anio = new Date().getFullYear().toString().slice(-2);
        return `NS-${anio}-${String(contador).padStart(4, '0')}`;
    }
}

module.exports = { NotaSalida, ESTADOS_NS };

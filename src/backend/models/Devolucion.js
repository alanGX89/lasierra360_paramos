/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: DEVOLUCIÓN (DEV) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa una Devolución de productos no utilizados.
 *
 * Flujo:
 * 1. Franklin (técnico) CREA DEV después de ejecutar la OA
 * 2. Mayerly (administrativa) APRUEBA o RECHAZA la DEV
 * 3. Si se aprueba, los productos regresan al inventario
 *
 * Estados: pendiente, aprobada, rechazada, procesada
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const ESTADOS_DEV = {
    PENDIENTE: 'pendiente',
    APROBADA: 'aprobada',
    RECHAZADA: 'rechazada',
    PROCESADA: 'procesada'
};

const MOTIVOS_DEVOLUCION = {
    SOBRANTE: 'sobrante',
    DANADO: 'danado',
    VENCIDO: 'vencido',
    ERROR_DESPACHO: 'error_despacho',
    CAMBIO_ORDEN: 'cambio_orden',
    OTRO: 'otro'
};

class Devolucion {
    /**
     * Constructor de la devolución
     * @param {Object} data - Datos de la devolución
     */
    constructor(data = {}) {
        this.id = data.id || null;
        this.numero_dev = data.numero_dev || '';
        this.nota_salida_id = data.nota_salida_id || null;
        this.numero_ns = data.numero_ns || '';
        this.orden_aplicacion_id = data.orden_aplicacion_id || null;
        this.numero_oa = data.numero_oa || '';
        this.fecha_devolucion = data.fecha_devolucion || new Date().toISOString().split('T')[0];
        this.motivo_general = data.motivo_general || MOTIVOS_DEVOLUCION.SOBRANTE;
        this.observaciones = data.observaciones || '';
        this.devuelto_por = data.devuelto_por || '';
        this.devuelto_por_id = data.devuelto_por_id || null;
        this.recibido_por = data.recibido_por || '';
        this.recibido_por_id = data.recibido_por_id || null;
        this.fecha_recepcion = data.fecha_recepcion || null;
        this.aprobado_por = data.aprobado_por || '';
        this.aprobado_por_id = data.aprobado_por_id || null;
        this.fecha_aprobacion = data.fecha_aprobacion || null;
        this.motivo_rechazo = data.motivo_rechazo || null;
        this.firma_devolucion = data.firma_devolucion || null;
        this.firma_recepcion = data.firma_recepcion || null;
        this.estado = data.estado || ESTADOS_DEV.PENDIENTE;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();

        // Relaciones
        this.items = data.items || []; // Productos devueltos con cantidades
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GETTERS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    get estaPendiente() {
        return this.estado === ESTADOS_DEV.PENDIENTE;
    }

    get estaAprobada() {
        return this.estado === ESTADOS_DEV.APROBADA;
    }

    get estaRechazada() {
        return this.estado === ESTADOS_DEV.RECHAZADA;
    }

    get estaProcesada() {
        return this.estado === ESTADOS_DEV.PROCESADA;
    }

    get puedeSerAprobada() {
        return this.estado === ESTADOS_DEV.PENDIENTE;
    }

    get puedeSerProcesada() {
        return this.estado === ESTADOS_DEV.APROBADA;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Aprueba la devolución
     * @param {string} aprobador - Nombre de quien aprueba
     * @param {number} aprobadorId - ID del aprobador
     */
    aprobar(aprobador, aprobadorId) {
        if (this.estado !== ESTADOS_DEV.PENDIENTE) {
            throw new Error('Solo se pueden aprobar devoluciones pendientes');
        }
        this.estado = ESTADOS_DEV.APROBADA;
        this.aprobado_por = aprobador;
        this.aprobado_por_id = aprobadorId;
        this.fecha_aprobacion = new Date().toISOString();
        this.updated_at = new Date().toISOString();
    }

    /**
     * Rechaza la devolución
     * @param {string} motivo - Motivo del rechazo
     */
    rechazar(motivo) {
        if (this.estado !== ESTADOS_DEV.PENDIENTE) {
            throw new Error('Solo se pueden rechazar devoluciones pendientes');
        }
        this.estado = ESTADOS_DEV.RECHAZADA;
        this.motivo_rechazo = motivo;
        this.updated_at = new Date().toISOString();
    }

    /**
     * Marca como procesada (productos reingresados al inventario)
     * @param {string} receptor - Nombre de quien recibe
     * @param {number} receptorId - ID del receptor
     */
    procesar(receptor, receptorId) {
        if (this.estado !== ESTADOS_DEV.APROBADA) {
            throw new Error('Solo se pueden procesar devoluciones aprobadas');
        }
        this.estado = ESTADOS_DEV.PROCESADA;
        this.recibido_por = receptor;
        this.recibido_por_id = receptorId;
        this.fecha_recepcion = new Date().toISOString();
        this.updated_at = new Date().toISOString();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE VALIDACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    validar() {
        const errores = [];

        // numero_dev NO se valida acá: se genera automáticamente en
        // DevolucionRepository.crear() (contador transaccional por año),
        // recién al momento de insertar. Exigirlo acá hacía fallar toda
        // creación de devolución con "número requerido" sin excepción.

        if (!this.nota_salida_id && !this.orden_aplicacion_id) {
            errores.push('Debe especificar la nota de salida u orden de aplicación');
        }

        if (!this.fecha_devolucion) {
            errores.push('La fecha de devolución es requerida');
        }

        if (!this.motivo_general) {
            errores.push('El motivo de devolución es requerido');
        }

        if (!this.devuelto_por) {
            errores.push('Debe especificar quién realiza la devolución');
        }

        if (this.items.length === 0) {
            errores.push('Debe especificar al menos un producto a devolver');
        }

        // Validar que cada item tenga cantidad válida
        this.items.forEach((item, index) => {
            if (!item.cantidad || item.cantidad <= 0) {
                errores.push(`El producto ${index + 1} debe tener cantidad mayor a 0`);
            }
        });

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
            numero_dev: this.numero_dev,
            numeroDEV: this.numero_dev,
            nota_salida_id: this.nota_salida_id,
            numero_ns: this.numero_ns,
            orden_aplicacion_id: this.orden_aplicacion_id,
            numero_oa: this.numero_oa,
            fecha_devolucion: this.fecha_devolucion,
            fechaDevolucion: this.fecha_devolucion,
            motivo_general: this.motivo_general,
            motivoGeneral: this.motivo_general,
            observaciones: this.observaciones,
            devuelto_por: this.devuelto_por,
            devueltoPor: this.devuelto_por,
            recibido_por: this.recibido_por,
            recibidoPor: this.recibido_por,
            fecha_recepcion: this.fecha_recepcion,
            aprobado_por: this.aprobado_por,
            aprobadoPor: this.aprobado_por,
            fecha_aprobacion: this.fecha_aprobacion,
            motivo_rechazo: this.motivo_rechazo,
            firma_devolucion: this.firma_devolucion,
            firma_recepcion: this.firma_recepcion,
            estado: this.estado,
            created_at: this.created_at,
            updated_at: this.updated_at,
            items: this.items,
            // Estados computados
            estaPendiente: this.estaPendiente,
            estaAprobada: this.estaAprobada,
            estaRechazada: this.estaRechazada,
            estaProcesada: this.estaProcesada,
            puedeSerAprobada: this.puedeSerAprobada,
            puedeSerProcesada: this.puedeSerProcesada
        };
    }

    toDatabase() {
        return {
            id: this.id,
            numero_dev: this.numero_dev,
            nota_salida_id: this.nota_salida_id,
            numero_ns: this.numero_ns,
            orden_aplicacion_id: this.orden_aplicacion_id,
            numero_oa: this.numero_oa,
            fecha_devolucion: this.fecha_devolucion,
            motivo_general: this.motivo_general,
            observaciones: this.observaciones,
            devuelto_por: this.devuelto_por,
            devuelto_por_id: this.devuelto_por_id,
            recibido_por: this.recibido_por,
            recibido_por_id: this.recibido_por_id,
            fecha_recepcion: this.fecha_recepcion,
            aprobado_por: this.aprobado_por,
            aprobado_por_id: this.aprobado_por_id,
            fecha_aprobacion: this.fecha_aprobacion,
            motivo_rechazo: this.motivo_rechazo,
            firma_devolucion: this.firma_devolucion,
            firma_recepcion: this.firma_recepcion,
            estado: this.estado,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    static fromDatabase(row) {
        if (!row) return null;
        return new Devolucion(row);
    }

    static getEstados() {
        return ESTADOS_DEV;
    }

    static getMotivos() {
        return MOTIVOS_DEVOLUCION;
    }

    static generarNumeroDEV(contador) {
        const anio = new Date().getFullYear().toString().slice(-2);
        return `DEV-${anio}-${String(contador).padStart(4, '0')}`;
    }
}

module.exports = { Devolucion, ESTADOS_DEV, MOTIVOS_DEVOLUCION };

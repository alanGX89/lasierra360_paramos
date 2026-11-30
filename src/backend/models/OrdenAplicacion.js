/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: ORDEN DE APLICACIÓN (OA) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa una Orden de Aplicación agrícola.
 *
 * Flujo:
 * 1. Franklin (técnico) CREA la OA
 * 2. Ricardo (gerente) APRUEBA o RECHAZA
 * 3. Mayerly (administrativa) genera NS para despacho
 *
 * Estados: borrador, pendiente, aprobada, rechazada, ejecutada, cancelada
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

// Estados posibles de una Orden de Aplicación
const ESTADOS_OA = {
    BORRADOR: 'borrador',
    PENDIENTE: 'pendiente',
    APROBADA: 'aprobada',
    RECHAZADA: 'rechazada',
    EJECUTADA: 'ejecutada',
    CANCELADA: 'cancelada'
};

class OrdenAplicacion {
    /**
     * Constructor de la orden
     * @param {Object} data - Datos de la orden
     */
    constructor(data = {}) {
        this.id = data.id || null;
        this.numero_orden = data.numero_orden || '';
        this.fecha_orden = data.fecha_orden || new Date().toISOString().split('T')[0];
        this.hora_orden = data.hora_orden || null;
        this.fecha_ejecucion = data.fecha_ejecucion || null;
        this.dias_estimados = data.dias_estimados || 1;
        this.fecha_culminacion = data.fecha_culminacion || null;
        this.propiedad = data.propiedad || 'RIO VERDE';
        this.campania = data.campania || '';
        this.turno_recomendado = data.turno_recomendado || '';
        this.horario_especifico = data.horario_especifico || '';
        this.tecnico = data.tecnico || '';
        this.tecnico_id = data.tecnico_id || null;
        this.cultivo = data.cultivo || '';
        this.otro_cultivo = data.otro_cultivo || '';
        this.variedad = data.variedad || '';
        this.ciclo_variedad = data.ciclo_variedad || '';
        this.autoriza = data.autoriza || '';
        this.autoriza_id = data.autoriza_id || null;
        this.numero_operadores = data.numero_operadores || 1;
        this.comentarios_supervisor = data.comentarios_supervisor || '';
        this.area_total = data.area_total || 0;
        this.firma_recepcion = data.firma_recepcion || null;
        this.firma_operador = data.firma_operador || null;
        this.tipo_proceso = data.tipo_proceso || 'fumigacion';
        this.datos_proceso = data.datos_proceso || {};
        this.auxiliar_id = data.auxiliar_id || null;
        this.auxiliar_nombre = data.auxiliar_nombre || '';
        this.estado = data.estado || ESTADOS_OA.BORRADOR;
        this.motivo_rechazo = data.motivo_rechazo || null;
        this.fecha_aprobacion = data.fecha_aprobacion || null;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();

        // Relaciones
        this.lotes = data.lotes || [];
        this.operadores = data.operadores || [];
        this.productos = data.productos || [];
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GETTERS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    get esBorrador() {
        return this.estado === ESTADOS_OA.BORRADOR;
    }

    get estaPendiente() {
        return this.estado === ESTADOS_OA.PENDIENTE;
    }

    get estaAprobada() {
        return this.estado === ESTADOS_OA.APROBADA;
    }

    get estaRechazada() {
        return this.estado === ESTADOS_OA.RECHAZADA;
    }

    get estaEjecutada() {
        return this.estado === ESTADOS_OA.EJECUTADA;
    }

    get estaCancelada() {
        return this.estado === ESTADOS_OA.CANCELADA;
    }

    get puedeSerEditada() {
        return this.estado === ESTADOS_OA.BORRADOR || this.estado === ESTADOS_OA.RECHAZADA;
    }

    get puedeSerAprobada() {
        return this.estado === ESTADOS_OA.PENDIENTE;
    }

    get puedeGenerarNS() {
        return this.estado === ESTADOS_OA.APROBADA;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Envía la OA para aprobación
     */
    enviarParaAprobacion() {
        if (this.estado !== ESTADOS_OA.BORRADOR && this.estado !== ESTADOS_OA.RECHAZADA) {
            throw new Error('Solo se pueden enviar órdenes en borrador o rechazadas');
        }
        this.estado = ESTADOS_OA.PENDIENTE;
        this.updated_at = new Date().toISOString();
    }

    /**
     * Aprueba la OA
     * @param {string} aprobador - Nombre del aprobador
     */
    aprobar(aprobador) {
        if (this.estado !== ESTADOS_OA.PENDIENTE) {
            throw new Error('Solo se pueden aprobar órdenes pendientes');
        }
        this.estado = ESTADOS_OA.APROBADA;
        this.autoriza = aprobador;
        this.fecha_aprobacion = new Date().toISOString();
        this.updated_at = new Date().toISOString();
    }

    /**
     * Rechaza la OA
     * @param {string} motivo - Motivo del rechazo
     */
    rechazar(motivo) {
        if (this.estado !== ESTADOS_OA.PENDIENTE) {
            throw new Error('Solo se pueden rechazar órdenes pendientes');
        }
        this.estado = ESTADOS_OA.RECHAZADA;
        this.motivo_rechazo = motivo;
        this.updated_at = new Date().toISOString();
    }

    /**
     * Marca la OA como ejecutada
     */
    marcarEjecutada() {
        if (this.estado !== ESTADOS_OA.APROBADA) {
            throw new Error('Solo se pueden ejecutar órdenes aprobadas');
        }
        this.estado = ESTADOS_OA.EJECUTADA;
        this.fecha_culminacion = new Date().toISOString();
        this.updated_at = new Date().toISOString();
    }

    /**
     * Cancela la OA
     */
    cancelar() {
        if (this.estado === ESTADOS_OA.EJECUTADA) {
            throw new Error('No se pueden cancelar órdenes ejecutadas');
        }
        this.estado = ESTADOS_OA.CANCELADA;
        this.updated_at = new Date().toISOString();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE VALIDACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Valida los datos de la orden
     * @returns {Object} { valido: boolean, errores: string[] }
     */
    validar() {
        const errores = [];

        if (!this.numero_orden) {
            errores.push('El número de orden es requerido');
        }

        if (!this.fecha_orden) {
            errores.push('La fecha de orden es requerida');
        }

        if (!this.campania) {
            errores.push('La campaña es requerida');
        }

        if (!this.tecnico) {
            errores.push('El técnico es requerido');
        }

        if (!this.cultivo) {
            errores.push('El cultivo es requerido');
        }

        if (this.lotes.length === 0) {
            errores.push('Debe especificar al menos un lote');
        }

        if (this.productos.length === 0) {
            errores.push('Debe especificar al menos un producto');
        }

        if (this.area_total <= 0) {
            errores.push('El área total debe ser mayor a 0');
        }

        return {
            valido: errores.length === 0,
            errores
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CÁLCULO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Calcula el área total de los lotes
     */
    calcularAreaTotal() {
        this.area_total = this.lotes.reduce((sum, lote) => sum + parseFloat(lote.hectareas || 0), 0);
        return this.area_total;
    }

    /**
     * Calcula la cantidad total de cada producto
     */
    calcularCantidadesProductos() {
        this.productos.forEach(producto => {
            if (producto.dosis && this.area_total) {
                producto.cantidad_total = producto.dosis * this.area_total;
            }
        });
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE SERIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Convierte a objeto plano para JSON
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            numero_orden: this.numero_orden,
            numeroOrden: this.numero_orden, // Alias para frontend
            fecha_orden: this.fecha_orden,
            fechaOrden: this.fecha_orden,
            hora_orden: this.hora_orden,
            horaOrden: this.hora_orden,
            fecha_ejecucion: this.fecha_ejecucion,
            fechaEjecucion: this.fecha_ejecucion,
            dias_estimados: this.dias_estimados,
            diasEstimados: this.dias_estimados,
            fecha_culminacion: this.fecha_culminacion,
            fechaCulminacion: this.fecha_culminacion,
            propiedad: this.propiedad,
            campania: this.campania,
            turno_recomendado: this.turno_recomendado,
            turnoRecomendado: this.turno_recomendado,
            horario_especifico: this.horario_especifico,
            horarioEspecifico: this.horario_especifico,
            tecnico: this.tecnico,
            tecnico_id: this.tecnico_id,
            cultivo: this.cultivo,
            otro_cultivo: this.otro_cultivo,
            otroCultivo: this.otro_cultivo,
            variedad: this.variedad,
            ciclo_variedad: this.ciclo_variedad,
            cicloVariedad: this.ciclo_variedad,
            autoriza: this.autoriza,
            autoriza_id: this.autoriza_id,
            numero_operadores: this.numero_operadores,
            numeroOperadores: this.numero_operadores,
            comentarios_supervisor: this.comentarios_supervisor,
            comentariosSupervisor: this.comentarios_supervisor,
            area_total: this.area_total,
            areaTotal: this.area_total,
            area: this.area_total,
            tipo_proceso: this.tipo_proceso,
            tipoProceso: this.tipo_proceso,
            datos_proceso: this.datos_proceso,
            datosProceso: this.datos_proceso,
            firma_recepcion: this.firma_recepcion,
            firmaRecepcion: this.firma_recepcion,
            firma_operador: this.firma_operador,
            firmaOperador: this.firma_operador,
            auxiliar_id: this.auxiliar_id,
            auxiliar_nombre: this.auxiliar_nombre,
            auxiliarNombre: this.auxiliar_nombre,
            estado: this.estado,
            motivo_rechazo: this.motivo_rechazo,
            fecha_aprobacion: this.fecha_aprobacion,
            created_at: this.created_at,
            updated_at: this.updated_at,
            // Relaciones
            lotes: this.lotes,
            lotesDetalle: this.lotes,
            lote: this.lotes.map(l => l.lote || l.nombre).join(', '),
            operadores: this.operadores,
            productos: this.productos,
            // Estados computados
            esBorrador: this.esBorrador,
            estaPendiente: this.estaPendiente,
            estaAprobada: this.estaAprobada,
            estaRechazada: this.estaRechazada,
            estaEjecutada: this.estaEjecutada,
            puedeSerEditada: this.puedeSerEditada,
            puedeSerAprobada: this.puedeSerAprobada,
            puedeGenerarNS: this.puedeGenerarNS
        };
    }

    /**
     * Convierte a objeto para base de datos
     * @returns {Object}
     */
    toDatabase() {
        return {
            id: this.id,
            numero_orden: this.numero_orden,
            fecha_orden: this.fecha_orden,
            hora_orden: this.hora_orden,
            fecha_ejecucion: this.fecha_ejecucion,
            dias_estimados: this.dias_estimados,
            fecha_culminacion: this.fecha_culminacion,
            propiedad: this.propiedad,
            campania: this.campania,
            turno_recomendado: this.turno_recomendado,
            horario_especifico: this.horario_especifico,
            tecnico: this.tecnico,
            tecnico_id: this.tecnico_id,
            cultivo: this.cultivo,
            otro_cultivo: this.otro_cultivo,
            variedad: this.variedad,
            ciclo_variedad: this.ciclo_variedad,
            autoriza: this.autoriza,
            autoriza_id: this.autoriza_id,
            numero_operadores: this.numero_operadores,
            comentarios_supervisor: this.comentarios_supervisor,
            area_total: this.area_total,
            tipo_proceso: this.tipo_proceso,
            datos_proceso: typeof this.datos_proceso === 'string' ? this.datos_proceso : JSON.stringify(this.datos_proceso),
            firma_recepcion: this.firma_recepcion,
            firma_operador: this.firma_operador,
            auxiliar_id: this.auxiliar_id,
            auxiliar_nombre: this.auxiliar_nombre,
            estado: this.estado,
            motivo_rechazo: this.motivo_rechazo,
            fecha_aprobacion: this.fecha_aprobacion,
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
     * @returns {OrdenAplicacion}
     */
    static fromDatabase(row) {
        if (!row) return null;
        return new OrdenAplicacion(row);
    }

    /**
     * Obtiene los estados posibles
     * @returns {Object}
     */
    static getEstados() {
        return ESTADOS_OA;
    }

    /**
     * Genera el próximo número de orden
     * @param {string} campania - 'VERANO' o 'INVIERNO'
     * @param {number} anio - Año actual
     * @param {number} contador - Contador actual
     * @returns {string}
     */
    static generarNumeroOrden(campania, anio, contador) {
        const prefijo = campania === 'VERANO' ? 'VER' : 'INV';
        const anioCorto = anio.toString().slice(-2);
        const anioSiguiente = (anio + 1).toString().slice(-2);

        const prefijoCompleto = campania === 'VERANO'
            ? `${prefijo}${anioCorto}/${anioSiguiente}`
            : `${prefijo}${anioCorto}`;

        return `${prefijoCompleto}-OA-${String(contador).padStart(3, '0')}`;
    }
}

module.exports = { OrdenAplicacion, ESTADOS_OA };

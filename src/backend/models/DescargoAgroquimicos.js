/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: DESCARGO DE AGROQUÍMICOS (DA) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa un Descargo de Agroquímicos/Semillas.
 * Documento que registra el uso efectivo de productos en campo.
 *
 * Flujo:
 * 1. Franklin (técnico) EJECUTA la aplicación en campo
 * 2. Franklin CREA el DA con los productos efectivamente utilizados
 * 3. El DA reduce el inventario definitivamente
 *
 * Estados: borrador, registrado, validado
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const ESTADOS_DA = {
    BORRADOR: 'borrador',
    REGISTRADO: 'registrado',
    VALIDADO: 'validado'
};

class DescargoAgroquimicos {
    /**
     * Constructor del descargo
     * @param {Object} data - Datos del descargo
     */
    constructor(data = {}) {
        this.id = data.id || null;
        this.numero_da = data.numero_da || '';
        this.orden_aplicacion_id = data.orden_aplicacion_id || null;
        this.numero_oa = data.numero_oa || '';
        this.nota_salida_id = data.nota_salida_id || null;
        this.numero_ns = data.numero_ns || '';
        this.devolucion_id = data.devolucion_id || null;
        this.numero_dev = data.numero_dev || '';
        this.fecha_aplicacion = data.fecha_aplicacion || new Date().toISOString().split('T')[0];
        this.hora_inicio = data.hora_inicio || null;
        this.hora_fin = data.hora_fin || null;
        this.lotes_aplicados = data.lotes_aplicados || '';
        this.area_aplicada = data.area_aplicada || 0;
        this.condiciones_climaticas = data.condiciones_climaticas || '';
        this.temperatura = data.temperatura || null;
        this.humedad = data.humedad || null;
        this.velocidad_viento = data.velocidad_viento || null;
        this.boquilla = data.boquilla || '';
        this.caudal_lt_ha = data.caudal_lt_ha || null;
        this.tiempo_humedad = data.tiempo_humedad || '';
        this.ejecutado_por = data.ejecutado_por || '';
        this.ejecutado_por_id = data.ejecutado_por_id || null;
        this.operadores_campo = data.operadores_campo || '';
        this.maquinaria_utilizada = data.maquinaria_utilizada || '';
        this.observaciones = data.observaciones || '';
        this.incidencias = data.incidencias || '';
        this.firma_tecnico = data.firma_tecnico || null;
        this.estado = data.estado || ESTADOS_DA.BORRADOR;
        // Revisión de Mayerly: OK (validado) o devuelto al técnico con motivo
        this.validado_por = data.validado_por || '';
        this.validado_por_id = data.validado_por_id || null;
        this.fecha_validacion = data.fecha_validacion || null;
        // Firma de quien valida (FIRMA AUTORIZADA en el PDF): se copia sola de
        // su firma guardada en el perfil al dar el OK, no hace falta pedirla de nuevo.
        this.firma_validacion = data.firma_validacion || null;
        this.motivo_rechazo = data.motivo_rechazo || '';
        // Mapa de aplicación: recetas de tanque, áreas dibujadas y ha por lote
        this.mapa_aplicacion = data.mapa_aplicacion || null;
        this.rechazado_por = data.rechazado_por || '';
        this.fecha_rechazo = data.fecha_rechazo || null;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();

        // Relaciones
        this.productos_aplicados = data.productos_aplicados || [];
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GETTERS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    get esBorrador() {
        return this.estado === ESTADOS_DA.BORRADOR;
    }

    get estaRegistrado() {
        return this.estado === ESTADOS_DA.REGISTRADO;
    }

    get estaValidado() {
        return this.estado === ESTADOS_DA.VALIDADO;
    }

    get puedeSerEditado() {
        return this.estado === ESTADOS_DA.BORRADOR;
    }

    get puedeSerRegistrado() {
        return this.estado === ESTADOS_DA.BORRADOR;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE ESTADO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Registra el descargo (cierra edición)
     */
    registrar() {
        if (this.estado !== ESTADOS_DA.BORRADOR) {
            throw new Error('Solo se pueden registrar descargas en borrador');
        }
        this.estado = ESTADOS_DA.REGISTRADO;
        this.updated_at = new Date().toISOString();
    }

    /**
     * Valida el descargo (confirmación final)
     */
    validar() {
        if (this.estado !== ESTADOS_DA.REGISTRADO) {
            throw new Error('Solo se pueden validar descargas registradas');
        }
        this.estado = ESTADOS_DA.VALIDADO;
        this.updated_at = new Date().toISOString();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE VALIDACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    validar_datos() {
        const errores = [];

        if (!this.numero_da) {
            errores.push('El número de descargo es requerido');
        }

        if (!this.orden_aplicacion_id) {
            errores.push('La orden de aplicación es requerida');
        }

        if (!this.fecha_aplicacion) {
            errores.push('La fecha de aplicación es requerida');
        }

        if (!this.ejecutado_por) {
            errores.push('Debe especificar quién ejecutó la aplicación');
        }

        if (this.area_aplicada <= 0) {
            errores.push('El área aplicada debe ser mayor a 0');
        }

        if (this.productos_aplicados.length === 0) {
            errores.push('Debe especificar al menos un producto aplicado');
        }

        // Validar productos: uno puede volver entero a bodega (aplicado 0, decisión
        // agronómica en campo), pero algo se tuvo que aplicar
        this.productos_aplicados.forEach((prod, index) => {
            if (prod.cantidad_aplicada == null || parseFloat(prod.cantidad_aplicada) < 0) {
                errores.push(`El producto ${index + 1} debe tener una cantidad aplicada válida`);
            }
        });
        if (this.productos_aplicados.length && !this.productos_aplicados.some(p => parseFloat(p.cantidad_aplicada) > 0)) {
            errores.push('Ningún producto tiene cantidad aplicada');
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
     * Calcula el tiempo total de aplicación
     * @returns {number} Minutos totales
     */
    calcularTiempoAplicacion() {
        if (!this.hora_inicio || !this.hora_fin) return 0;

        const inicio = new Date(`2000-01-01T${this.hora_inicio}`);
        const fin = new Date(`2000-01-01T${this.hora_fin}`);

        return Math.round((fin - inicio) / (1000 * 60));
    }

    /**
     * Calcula la diferencia entre lo despachado y lo aplicado
     * @returns {Array} Lista de diferencias por producto
     */
    calcularDiferencias() {
        return this.productos_aplicados.map(prod => ({
            producto: prod.nombre,
            despachado: prod.cantidad_despachada || 0,
            aplicado: prod.cantidad_aplicada || 0,
            diferencia: (prod.cantidad_despachada || 0) - (prod.cantidad_aplicada || 0)
        }));
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE SERIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    toJSON() {
        return {
            id: this.id,
            numero_da: this.numero_da,
            numeroDA: this.numero_da,
            orden_aplicacion_id: this.orden_aplicacion_id,
            numero_oa: this.numero_oa,
            nota_salida_id: this.nota_salida_id,
            numero_ns: this.numero_ns,
            devolucion_id: this.devolucion_id,
            numero_dev: this.numero_dev,
            fecha_aplicacion: this.fecha_aplicacion,
            fechaAplicacion: this.fecha_aplicacion,
            hora_inicio: this.hora_inicio,
            horaInicio: this.hora_inicio,
            hora_fin: this.hora_fin,
            horaFin: this.hora_fin,
            lotes_aplicados: this.lotes_aplicados,
            lotesAplicados: this.lotes_aplicados,
            area_aplicada: this.area_aplicada,
            areaAplicada: this.area_aplicada,
            condiciones_climaticas: this.condiciones_climaticas,
            condicionesClimaticas: this.condiciones_climaticas,
            temperatura: this.temperatura,
            humedad: this.humedad,
            velocidad_viento: this.velocidad_viento,
            velocidadViento: this.velocidad_viento,
            boquilla: this.boquilla,
            caudal_lt_ha: this.caudal_lt_ha,
            caudalLtHa: this.caudal_lt_ha,
            tiempo_humedad: this.tiempo_humedad,
            tiempoHumedad: this.tiempo_humedad,
            ejecutado_por: this.ejecutado_por,
            ejecutadoPor: this.ejecutado_por,
            operadores_campo: this.operadores_campo,
            operadoresCampo: this.operadores_campo,
            maquinaria_utilizada: this.maquinaria_utilizada,
            maquinariaUtilizada: this.maquinaria_utilizada,
            observaciones: this.observaciones,
            incidencias: this.incidencias,
            firma_tecnico: this.firma_tecnico,
            estado: this.estado,
            validado_por: this.validado_por,
            validado_por_id: this.validado_por_id,
            fecha_validacion: this.fecha_validacion,
            firma_validacion: this.firma_validacion,
            motivo_rechazo: this.motivo_rechazo,
            mapa_aplicacion: this.mapa_aplicacion,
            rechazado_por: this.rechazado_por,
            fecha_rechazo: this.fecha_rechazo,
            created_at: this.created_at,
            updated_at: this.updated_at,
            productos_aplicados: this.productos_aplicados,
            productosAplicados: this.productos_aplicados,
            // Computados
            tiempoAplicacion: this.calcularTiempoAplicacion(),
            diferencias: this.calcularDiferencias(),
            esBorrador: this.esBorrador,
            estaRegistrado: this.estaRegistrado,
            estaValidado: this.estaValidado,
            puedeSerEditado: this.puedeSerEditado
        };
    }

    toDatabase() {
        return {
            id: this.id,
            numero_da: this.numero_da,
            orden_aplicacion_id: this.orden_aplicacion_id,
            numero_oa: this.numero_oa,
            nota_salida_id: this.nota_salida_id,
            numero_ns: this.numero_ns,
            devolucion_id: this.devolucion_id,
            numero_dev: this.numero_dev,
            fecha_aplicacion: this.fecha_aplicacion,
            hora_inicio: this.hora_inicio,
            hora_fin: this.hora_fin,
            lotes_aplicados: this.lotes_aplicados,
            area_aplicada: this.area_aplicada,
            condiciones_climaticas: this.condiciones_climaticas,
            temperatura: this.temperatura,
            humedad: this.humedad,
            velocidad_viento: this.velocidad_viento,
            boquilla: this.boquilla,
            caudal_lt_ha: this.caudal_lt_ha,
            tiempo_humedad: this.tiempo_humedad,
            ejecutado_por: this.ejecutado_por,
            ejecutado_por_id: this.ejecutado_por_id,
            operadores_campo: this.operadores_campo,
            maquinaria_utilizada: this.maquinaria_utilizada,
            observaciones: this.observaciones,
            incidencias: this.incidencias,
            firma_tecnico: this.firma_tecnico,
            estado: this.estado,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    static fromDatabase(row) {
        if (!row) return null;
        return new DescargoAgroquimicos(row);
    }

    static getEstados() {
        return ESTADOS_DA;
    }

    static generarNumeroDA(contador) {
        const anio = new Date().getFullYear().toString().slice(-2);
        return `DA-${anio}-${String(contador).padStart(4, '0')}`;
    }
}

module.exports = { DescargoAgroquimicos, ESTADOS_DA };

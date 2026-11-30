/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: ORDEN DE APLICACIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Lógica de negocio para Órdenes de Aplicación (OA).
 *
 * Flujo de estados:
 * BORRADOR → PENDIENTE → APROBADA → EJECUTADA
 *                     ↘ RECHAZADA ↗
 *
 * @version 2.0.0 - PostgreSQL (async/await)
 * @date 2026-01-29
 */

const { OrdenAplicacion, ESTADOS_OA } = require('../models/OrdenAplicacion');
const { esNumeroBorrador, numeroBorrador } = require('../utils/numeracion');

// Dos personas guardando a la vez pueden calcular el mismo número: se reintenta
// con el siguiente (numero_orden es UNIQUE, nunca queda repetido).
const REINTENTOS_NUMERO = 3;
const esNumeroRepetido = (e) => e && e.code === '23505' && /numero_orden/.test(e.constraint || e.detail || '');

class OrdenAplicacionService {
    /**
     * Constructor
     * @param {OrdenAplicacionRepository} ordenRepository - Repositorio de órdenes
     * @param {ProductoRepository} productoRepository - Repositorio de productos (opcional)
     */
    constructor(ordenRepository, productoRepository = null) {
        this.ordenRepository = ordenRepository;
        
        this.productoRepository = productoRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todas las órdenes
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<OrdenAplicacion[]>}
     */
    async obtenerTodas(filtros = {}) {
        return await this.ordenRepository.obtenerTodas(filtros);
    }

    /**
     * Obtiene una orden por ID
     * @param {number} id - ID de la orden
     * @returns {Promise<OrdenAplicacion|null>}
     */
    async obtenerPorId(id) {
        return await this.ordenRepository.obtenerPorId(id);
    }

    /**
     * Obtiene una orden por número
     * @param {string} numeroOrden - Número de orden
     * @returns {Promise<OrdenAplicacion|null>}
     */
    async obtenerPorNumero(numeroOrden) {
        return await this.ordenRepository.obtenerPorNumero(numeroOrden);
    }

    /**
     * Obtiene órdenes pendientes de aprobación
     * @returns {Promise<OrdenAplicacion[]>}
     */
    async obtenerPendientesAprobacion() {
        return await this.ordenRepository.obtenerPendientesAprobacion();
    }

    /**
     * Obtiene órdenes aprobadas (listas para NS)
     * @returns {Promise<OrdenAplicacion[]>}
     */
    async obtenerAprobadas() {
        return await this.ordenRepository.obtenerAprobadas();
    }

    /**
     * Obtiene el próximo número de orden
     * @param {string} campania - 'VERANO' o 'INVIERNO'
     * @param {number} anio - Año
     * @returns {Promise<Object>}
     */
    async obtenerProximoNumero(campania, anio) {
        return await this.ordenRepository.obtenerProximoNumero(campania, anio);
    }

    /**
     * Obtiene estadísticas de órdenes
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        return await this.ordenRepository.obtenerEstadisticas();
    }

    /**
     * Obtiene el flujo completo de OA con documentos relacionados (NS, DEV, DA)
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<Object[]>}
     */
    async obtenerFlujoCompleto(filtros = {}) {
        return await this.ordenRepository.obtenerFlujoCompleto(filtros);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CREACIÓN Y ACTUALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una nueva orden de aplicación
     * @param {Object} datos - Datos de la orden
     * @param {Object} usuario - Usuario que crea la orden
     * @returns {Promise<Object>} { success, orden, errores }
     */
    async crear(datos, usuario) {
        try {
            console.log('[OA Service] Creando orden con datos:', {
                numero: datos.numero_orden,
                lotes: datos.lotes?.length,
                productos: datos.productos?.length,
                estado: datos.estado
            });

            // Mapear camelCase del frontend a snake_case del modelo
            const datosMapeados = {
                numero_orden: datos.numero_orden || datos.numeroOrden,
                fecha_orden: datos.fecha_orden || datos.fechaOrden || new Date().toISOString().split('T')[0],
                propiedad: datos.propiedad || 'RIO VERDE',
                campania: datos.campania || '',
                cultivo: datos.cultivo || '',
                variedad: datos.variedad || '',
                tipo_proceso: datos.tipo_proceso || 'fumigacion',
                datos_proceso: datos.datos_proceso || {},
                fecha_ejecucion: datos.fecha_ejecucion || datos.fechaEjecucion || null,
                dias_estimados: datos.dias_estimados || datos.diasEstimados || 1,
                turno_recomendado: datos.turnoRecomendado || datos.turno_recomendado || '',
                horario_especifico: datos.horarioEspecifico || datos.horario_especifico || '',
                ciclo_variedad: datos.cicloVariedad || datos.ciclo_variedad || '',
                autoriza: datos.autoriza || '',
                numero_operadores: datos.numeroOperadores || datos.numero_operadores || 1,
                comentarios_supervisor: datos.comentariosSupervisor || datos.comentarios_supervisor || '',
                area_total: datos.areaTotal || datos.area_total || 0,
                firma_recepcion: datos.firmaRecepcion || datos.firma_recepcion || null,
                firma_operador: datos.firmaOperador || datos.firma_operador || null,
                auxiliar_id: datos.auxiliar_id || datos.auxiliarId || null,
                auxiliar_nombre: datos.auxiliar_nombre || datos.auxiliarNombre || '',
                lotes: datos.lotes || [],
                operadores: datos.operadores || [],
                productos: this._mapearProductos(datos.productos)
            };

            // Crear instancia de orden
            const orden = new OrdenAplicacion({
                ...datosMapeados,
                tecnico: usuario.nombre_completo || usuario.username,
                tecnico_id: usuario.id,
                // Al emitir (estado 'pendiente') la orden queda aprobada de una vez: ya no
                // pasa por aprobación gerencial. Se aplica después de guardarla.
                estado: datos.estado === ESTADOS_OA.PENDIENTE ? ESTADOS_OA.BORRADOR : (datos.estado || ESTADOS_OA.BORRADOR)
            });
            const emitirAlCrear = datos.estado === ESTADOS_OA.PENDIENTE;

            // Calcular área total si tiene lotes
            if (orden.lotes && orden.lotes.length > 0) {
                orden.calcularAreaTotal();
            }

            // Calcular cantidades de productos
            if (orden.productos && orden.productos.length > 0) {
                orden.calcularCantidadesProductos();
            }

            // Número ANTES de validar (lo genera el sistema, no el usuario).
            // Borrador: número provisional, no ocupa el correlativo de la campaña.
            // Emitida: el número que trae (órdenes del papel) si está libre; si no, el siguiente.
            const numeroPedido = esNumeroBorrador(orden.numero_orden) ? '' : orden.numero_orden;
            const asignarNumero = async (reintento) => {
                if (!emitirAlCrear) {
                    orden.numero_orden = await numeroBorrador(this.ordenRepository.db);
                } else if (reintento || !numeroPedido || await this.ordenRepository.obtenerPorNumero(numeroPedido)) {
                    const anio = new Date(orden.fecha_orden).getFullYear();
                    orden.numero_orden = (await this.ordenRepository.obtenerProximoNumero(orden.campania, anio, orden.fecha_orden)).numeroOrden;
                } else {
                    orden.numero_orden = numeroPedido;
                }
            };
            await asignarNumero(false);

            // Validar (después de calcular área y asignar número de orden)
            const validacion = orden.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            // Guardar
            let ordenCreada;
            for (let intento = 1; ; intento++) {
                try {
                    ordenCreada = await this.ordenRepository.crear(orden);
                    break;
                } catch (e) {
                    if (!esNumeroRepetido(e) || intento >= REINTENTOS_NUMERO) throw e;
                    await asignarNumero(true);
                }
            }
            if (emitirAlCrear) {
                ordenCreada = await this._emitirOrden(ordenCreada.id, usuario);
            }

            return { success: true, orden: ordenCreada };

        } catch (error) {
            console.error('Error al crear orden:', error.message);
            return { success: false, errores: [error.message] };
        }
    }

    /**
     * Actualiza una orden existente
     * @param {number} id - ID de la orden
     * @param {Object} datos - Datos a actualizar
     * @param {Object} usuario - Usuario que actualiza
     * @returns {Promise<Object>} { success, orden, errores }
     */
    async actualizar(id, datos, usuario) {
        try {
            const ordenExistente = await this.ordenRepository.obtenerPorId(id);
            if (!ordenExistente) {
                return { success: false, errores: ['Orden no encontrada'] };
            }

            // Solo se pueden editar órdenes en borrador o rechazadas
            if (!ordenExistente.puedeSerEditada) {
                return {
                    success: false,
                    errores: ['Solo se pueden editar órdenes en borrador o rechazadas']
                };
            }

            // Actualizar datos. El número, el estado y quién la creó no se cambian
            // por aquí: el número oficial se da al emitir (enviarParaAprobacion).
            const {
                id: _id, numero_orden: _num, numeroOrden: _num2, estado: _estado,
                tecnico: _tec, tecnico_id: _tecId, ...cambios
            } = datos || {};
            if (cambios.productos) cambios.productos = this._mapearProductos(cambios.productos);
            Object.assign(ordenExistente, cambios);
            ordenExistente.updated_at = new Date().toISOString();

            // Recalcular
            if (ordenExistente.lotes && ordenExistente.lotes.length > 0) {
                ordenExistente.calcularAreaTotal();
            }
            if (ordenExistente.productos && ordenExistente.productos.length > 0) {
                ordenExistente.calcularCantidadesProductos();
            }

            // Validar
            const validacion = ordenExistente.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            // Guardar
            const ordenActualizada = await this.ordenRepository.actualizar(ordenExistente);

            return { success: true, orden: ordenActualizada };

        } catch (error) {
            console.error('Error al actualizar orden:', error.message);
            return { success: false, errores: [error.message] };
        }
    }

    /**
     * Productos tal como los guarda la base: unidad del ENUM (sin /ha) y dosis > 0
     * @private
     */
    _mapearProductos(productos) {
        return (productos || []).map(p => {
            // Normalizar unidad: quitar /ha y mapear a valores válidos del ENUM
            let unidad = (p.unidad || 'L').replace(/\/ha/i, '').trim();
            const unidadesValidas = ['L', 'kg', 'g', 'ml', 'und', 'sacos'];
            // Mapear variantes comunes
            const mapUnidades = { 'lt': 'L', 'l': 'L', 'litros': 'L', 'kilos': 'kg', 'gramos': 'g', 'mililitros': 'ml', 'unidades': 'und' };
            if (mapUnidades[unidad.toLowerCase()]) {
                unidad = mapUnidades[unidad.toLowerCase()];
            }
            if (!unidadesValidas.includes(unidad)) {
                unidad = 'L'; // Default seguro
            }
            return {
                nombre: p.nombre || '',
                ingrediente_activo: p.ingredienteActivo || p.ingrediente_activo || '',
                segmento: p.segmento || '',
                dosis: parseFloat(p.dosis) > 0 ? parseFloat(p.dosis) : null,
                unidad: unidad,
                cantidad_total: p.cantidadTotal || p.cantidad_total || 0,
                es_excepcion: p.esExcepcion || p.es_excepcion || false
            };
        });
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE FLUJO DE TRABAJO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Emite la orden: queda aprobada directamente (sin aprobación gerencial) y
     * figura como autorizada por quien la emite.
     * @private
     */
    async _emitirOrden(id, usuario) {
        return this.ordenRepository.actualizarEstado(id, ESTADOS_OA.APROBADA, {
            autoriza: usuario.nombre_completo || usuario.username,
            autoriza_id: usuario.id
        });
    }

    /**
     * Emite una orden guardada como borrador (o rechazada): pasa a aprobada
     * @param {number} id - ID de la orden
     * @param {Object} usuario - Usuario que envía
     * @returns {Promise<Object>} { success, orden, error }
     */
    async enviarParaAprobacion(id, usuario) {
        try {
            const orden = await this.ordenRepository.obtenerPorId(id);
            if (!orden) {
                return { success: false, error: 'Orden no encontrada' };
            }

            // Validar que la orden esté completa
            const validacion = orden.validar();
            if (!validacion.valido) {
                return {
                    success: false,
                    error: 'La orden tiene datos incompletos',
                    errores: validacion.errores
                };
            }

            orden.enviarParaAprobacion();

            // El borrador recién ahora toma su número: el siguiente de la campaña
            // a la fecha de hoy (que pasa a ser la fecha de la orden).
            if (esNumeroBorrador(orden.numero_orden)) {
                const hoy = new Date().toISOString().split('T')[0];
                for (let intento = 1; ; intento++) {
                    const { numeroOrden } = await this.ordenRepository.obtenerProximoNumero(orden.campania, null, hoy);
                    try {
                        await this.ordenRepository.asignarNumero(id, numeroOrden, hoy);
                        break;
                    } catch (e) {
                        if (!esNumeroRepetido(e) || intento >= REINTENTOS_NUMERO) throw e;
                    }
                }
            }

            const ordenActualizada = await this._emitirOrden(id, usuario);

            return { success: true, orden: ordenActualizada };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Aprueba una orden
     * @param {number} id - ID de la orden
     * @param {Object} usuario - Usuario que aprueba (debe ser gerente)
     * @returns {Promise<Object>} { success, orden, error }
     */
    async aprobar(id, usuario) {
        try {
            const orden = await this.ordenRepository.obtenerPorId(id);
            if (!orden) {
                return { success: false, error: 'Orden no encontrada' };
            }

            if (!orden.puedeSerAprobada) {
                return {
                    success: false,
                    error: 'Solo se pueden aprobar órdenes pendientes'
                };
            }

            const ordenActualizada = await this.ordenRepository.actualizarEstado(
                id,
                ESTADOS_OA.APROBADA,
                {
                    autoriza: usuario.nombre_completo || usuario.username,
                    autoriza_id: usuario.id
                }
            );

            return { success: true, orden: ordenActualizada };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Rechaza una orden
     * @param {number} id - ID de la orden
     * @param {string} motivo - Motivo del rechazo
     * @param {Object} usuario - Usuario que rechaza (debe ser gerente)
     * @returns {Promise<Object>} { success, orden, error }
     */
    async rechazar(id, motivo, usuario) {
        try {
            if (!motivo || motivo.trim().length < 10) {
                return {
                    success: false,
                    error: 'Debe especificar un motivo de rechazo (mínimo 10 caracteres)'
                };
            }

            const orden = await this.ordenRepository.obtenerPorId(id);
            if (!orden) {
                return { success: false, error: 'Orden no encontrada' };
            }

            if (!orden.puedeSerAprobada) {
                return {
                    success: false,
                    error: 'Solo se pueden rechazar órdenes pendientes'
                };
            }

            const ordenActualizada = await this.ordenRepository.actualizarEstado(
                id,
                ESTADOS_OA.RECHAZADA,
                { motivo_rechazo: motivo }
            );

            return { success: true, orden: ordenActualizada };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Marca una orden como ejecutada
     * @param {number} id - ID de la orden
     * @param {Object} datosEjecucion - Datos de la ejecución (firmas, etc)
     * @param {Object} usuario - Usuario que marca la ejecución
     * @returns {Promise<Object>} { success, orden, error }
     */
    async marcarEjecutada(id, datosEjecucion = {}, usuario) {
        try {
            const orden = await this.ordenRepository.obtenerPorId(id);
            if (!orden) {
                return { success: false, error: 'Orden no encontrada' };
            }

            if (orden.estado !== ESTADOS_OA.APROBADA) {
                return {
                    success: false,
                    error: 'Solo se pueden ejecutar órdenes aprobadas'
                };
            }

            // Actualizar firmas si se proporcionan
            if (datosEjecucion.firma_recepcion || datosEjecucion.firma_operador) {
                orden.firma_recepcion = datosEjecucion.firma_recepcion || orden.firma_recepcion;
                orden.firma_operador = datosEjecucion.firma_operador || orden.firma_operador;
                await this.ordenRepository.actualizar(orden);
            }

            const ordenActualizada = await this.ordenRepository.actualizarEstado(
                id,
                ESTADOS_OA.EJECUTADA
            );

            return { success: true, orden: ordenActualizada };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Cancela una orden
     * @param {number} id - ID de la orden
     * @param {Object} usuario - Usuario que cancela
     * @returns {Promise<Object>} { success, error }
     */
    async cancelar(id, usuario) {
        try {
            const orden = await this.ordenRepository.obtenerPorId(id);
            if (!orden) {
                return { success: false, error: 'Orden no encontrada' };
            }

            if (orden.estado === ESTADOS_OA.EJECUTADA) {
                return {
                    success: false,
                    error: 'No se pueden cancelar órdenes ejecutadas'
                };
            }

            await this.ordenRepository.actualizarEstado(id, ESTADOS_OA.CANCELADA);

            return { success: true };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Elimina una orden (solo borradores)
     * @param {number} id - ID de la orden
     * @param {Object} usuario - Usuario que elimina
     * @returns {Promise<Object>} { success, error }
     */
    async eliminar(id, usuario) {
        try {
            const orden = await this.ordenRepository.obtenerPorId(id);
            if (!orden) {
                return { success: false, error: 'Orden no encontrada' };
            }

            if (orden.estado !== ESTADOS_OA.BORRADOR) {
                return {
                    success: false,
                    error: 'Solo se pueden eliminar órdenes en borrador'
                };
            }

            await this.ordenRepository.eliminar(id);

            return { success: true };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }
}

module.exports = OrdenAplicacionService;

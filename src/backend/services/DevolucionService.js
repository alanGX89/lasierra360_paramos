/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: DEVOLUCIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Lógica de negocio para Devoluciones (DEV).
 *
 * Flujo:
 * 1. Franklin ejecuta la aplicación
 * 2. Si hay productos sobrantes, Franklin crea DEV
 * 3. Mayerly aprueba la DEV
 * 4. Productos regresan al inventario
 *
 * @version 2.0.0 - PostgreSQL (async/await)
 * @date 2026-01-29
 */

const { Devolucion, ESTADOS_DEV, MOTIVOS_DEVOLUCION } = require('../models/Devolucion');

class DevolucionService {
    /**
     * Constructor
     * @param {DevolucionRepository} devRepository - Repositorio de devoluciones
     * @param {NotaSalidaRepository} nsRepository - Repositorio de NS (opcional)
     * @param {ProductoRepository} productoRepository - Repositorio de productos (opcional)
     */
    constructor(devRepository, nsRepository = null, productoRepository = null) {
        this.devRepository = devRepository;
        this.nsRepository = nsRepository;
        this.productoRepository = productoRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todas las devoluciones
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<Devolucion[]>}
     */
    async obtenerTodas(filtros = {}) {
        return await this.devRepository.obtenerTodas(filtros);
    }

    /**
     * Obtiene una devolución por ID
     * @param {number} id - ID de la devolución
     * @returns {Promise<Devolucion|null>}
     */
    async obtenerPorId(id) {
        return await this.devRepository.obtenerPorId(id);
    }

    /**
     * Obtiene una devolución por número
     * @param {string} numeroDEV - Número de DEV
     * @returns {Promise<Devolucion|null>}
     */
    async obtenerPorNumero(numeroDEV) {
        return await this.devRepository.obtenerPorNumero(numeroDEV);
    }

    /**
     * Obtiene devoluciones pendientes de aprobación
     * @returns {Promise<Devolucion[]>}
     */
    async obtenerPendientes() {
        return await this.devRepository.obtenerPendientes();
    }

    /**
     * Obtiene devoluciones por nota de salida
     * @param {number} nsId - ID de la NS
     * @returns {Promise<Devolucion[]>}
     */
    async obtenerPorNotaSalida(nsId) {
        return await this.devRepository.obtenerPorNotaSalida(nsId);
    }

    /**
     * Obtiene devoluciones por técnico
     * @param {number} tecnicoId - ID del técnico
     * @returns {Promise<Devolucion[]>}
     */
    async obtenerPorTecnico(tecnicoId) {
        return await this.devRepository.obtenerTodas({ devuelto_por_id: tecnicoId });
    }

    /**
     * Obtiene el próximo número de DEV
     * @returns {Promise<Object>}
     */
    async obtenerProximoNumero() {
        return await this.devRepository.obtenerProximoNumero();
    }

    /**
     * Obtiene estadísticas de devoluciones
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        return await this.devRepository.obtenerEstadisticas();
    }

    /**
     * Obtiene motivos de devolución
     * @returns {Object}
     */
    obtenerMotivos() {
        return MOTIVOS_DEVOLUCION;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CREACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una devolución desde una NS
     * @param {number} nsId - ID de la nota de salida
     * @param {Object} datos - Datos de la devolución
     * @param {Object} usuario - Usuario que crea (Franklin)
     * @returns {Promise<Object>} { success, devolucion, error }
     */
    async crearDesdeNS(nsId, datos, usuario) {
        try {
            // Verificar que existe la NS
            let ns = null;
            if (this.nsRepository) {
                ns = await this.nsRepository.obtenerPorId(nsId);
                if (!ns) {
                    return { success: false, error: 'Nota de salida no encontrada' };
                }

                if (!ns.estaEntregada) {
                    return { success: false, error: 'La NS debe estar entregada para crear devolución' };
                }
            }

            const devolucion = new Devolucion({
                nota_salida_id: nsId,
                numero_ns: datos.numero_ns || (ns ? ns.numero_ns : ''),
                orden_aplicacion_id: datos.orden_aplicacion_id || (ns ? ns.orden_aplicacion_id : null),
                // El número de la devolución hereda el de la OA (DEV-VER-25/26-035)
                numero_oa: datos.numero_oa || (ns ? ns.numero_oa : ''),
                fecha_devolucion: datos.fecha_devolucion || new Date().toISOString().split('T')[0],
                motivo_general: datos.motivo_general || MOTIVOS_DEVOLUCION.SOBRANTE,
                observaciones: datos.observaciones || '',
                devuelto_por: usuario.nombre_completo || usuario.username,
                devuelto_por_id: usuario.id,
                firma_devolucion: datos.firma_devolucion,
                items: datos.items || []
            });

            // Validar
            const validacion = devolucion.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            const devolucionCreada = await this.devRepository.crear(devolucion);

            return { success: true, devolucion: devolucionCreada };

        } catch (error) {
            console.error('Error al crear devolución:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Crea una devolución directamente
     * @param {Object} datos - Datos de la devolución
     * @param {Object} usuario - Usuario que crea
     * @returns {Promise<Object>} { success, devolucion, error }
     */
    async crear(datos, usuario) {
        try {
            const devolucion = new Devolucion({
                ...datos,
                devuelto_por: usuario.nombre_completo || usuario.username,
                devuelto_por_id: usuario.id
            });

            // Validar
            const validacion = devolucion.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            const devolucionCreada = await this.devRepository.crear(devolucion);

            return { success: true, devolucion: devolucionCreada };

        } catch (error) {
            console.error('Error al crear devolución:', error.message);
            return { success: false, error: error.message };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE FLUJO DE TRABAJO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Aprueba una devolución
     * @param {number} id - ID de la devolución
     * @param {Object} datos - Datos adicionales (firma)
     * @param {Object} usuario - Usuario que aprueba (Mayerly)
     * @returns {Promise<Object>} { success, devolucion, error }
     */
    async aprobar(id, datos, usuario) {
        try {
            const devolucion = await this.devRepository.obtenerPorId(id);
            if (!devolucion) {
                return { success: false, error: 'Devolución no encontrada' };
            }

            if (!devolucion.puedeSerAprobada) {
                return { success: false, error: 'La devolución no puede ser aprobada en su estado actual' };
            }

            const devActualizada = await this.devRepository.actualizarEstado(id, ESTADOS_DEV.APROBADA, {
                aprobado_por: usuario.nombre_completo || usuario.username,
                aprobado_por_id: usuario.id,
                firma_recepcion: datos.firma_recepcion
            });

            return { success: true, devolucion: devActualizada };

        } catch (error) {
            console.error('Error al aprobar devolución:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Rechaza una devolución
     * @param {number} id - ID de la devolución
     * @param {string} motivo - Motivo del rechazo
     * @param {Object} usuario - Usuario que rechaza
     * @returns {Promise<Object>} { success, devolucion, error }
     */
    async rechazar(id, motivo, usuario) {
        try {
            if (!motivo || motivo.trim().length < 10) {
                return { success: false, error: 'Debe especificar un motivo de rechazo (mínimo 10 caracteres)' };
            }

            const devolucion = await this.devRepository.obtenerPorId(id);
            if (!devolucion) {
                return { success: false, error: 'Devolución no encontrada' };
            }

            if (!devolucion.puedeSerAprobada) {
                return { success: false, error: 'La devolución no puede ser rechazada en su estado actual' };
            }

            const devActualizada = await this.devRepository.actualizarEstado(id, ESTADOS_DEV.RECHAZADA, {
                motivo_rechazo: motivo
            });

            return { success: true, devolucion: devActualizada };

        } catch (error) {
            console.error('Error al rechazar devolución:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Procesa una devolución (reingresa productos al inventario)
     * @param {number} id - ID de la devolución
     * @param {Object} datos - Datos de recepción
     * @param {Object} usuario - Usuario que procesa (Mayerly)
     * @returns {Promise<Object>} { success, devolucion, error }
     */
    async procesar(id, datos, usuario) {
        try {
            const devolucion = await this.devRepository.obtenerPorId(id);
            if (!devolucion) {
                return { success: false, error: 'Devolución no encontrada' };
            }

            if (!devolucion.puedeSerProcesada) {
                return { success: false, error: 'La devolución debe estar aprobada para procesarla' };
            }

            // Reingresar productos al inventario
            if (this.productoRepository && devolucion.items.length > 0) {
                const sinInventario = await this._resolverProductos(devolucion.items);
                if (sinInventario.length > 0) {
                    return { success: false, error: `Estos productos no están en el inventario: ${sinInventario.join(', ')}` };
                }
                await this._reingresarInventario(devolucion, usuario);
            }

            const devActualizada = await this.devRepository.actualizarEstado(id, ESTADOS_DEV.PROCESADA, {
                recibido_por: usuario.nombre_completo || usuario.username,
                recibido_por_id: usuario.id
            });

            return { success: true, devolucion: devActualizada };

        } catch (error) {
            console.error('Error al procesar devolución:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Aprueba y procesa en un solo paso
     * @param {number} id - ID de la devolución
     * @param {Object} datos - Datos de recepción
     * @param {Object} usuario - Usuario que aprueba y procesa
     * @returns {Promise<Object>} { success, devolucion, error }
     */
    async aprobarYProcesar(id, datos, usuario) {
        // Verificar antes de aprobar que todos los productos existen en el inventario;
        // si no, la devolución quedaría aprobada pero sin poder reingresar el stock.
        const devolucion = await this.devRepository.obtenerPorId(id);
        if (devolucion && this.productoRepository) {
            const sinInventario = await this._resolverProductos(devolucion.items);
            if (sinInventario.length > 0) {
                return { success: false, error: `Estos productos no están en el inventario: ${sinInventario.join(', ')}` };
            }
        }

        // Primero aprobar
        const resultadoAprobacion = await this.aprobar(id, datos, usuario);
        if (!resultadoAprobacion.success) {
            return resultadoAprobacion;
        }

        // Luego procesar
        return await this.procesar(id, datos, usuario);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS PRIVADOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Reingresa productos al inventario
     * @private
     */
    async _reingresarInventario(devolucion, usuario) {
        for (const item of devolucion.items) {
            // Solo reingresar productos en buen estado
            if (item.estado_producto && item.estado_producto !== 'bueno') continue;

            const cantidad = parseFloat(item.cantidad_devuelta ?? item.cantidad) || 0;
            if (cantidad <= 0 || !item.producto_id) continue;

            await this.productoRepository.actualizarStock(item.producto_id, cantidad, 'ingreso', {
                motivo: `Devolución ${devolucion.numero_dev}${devolucion.numero_ns ? ' de ' + devolucion.numero_ns : ''}`,
                documentoTipo: 'DEV',
                documentoId: devolucion.id,
                usuarioId: usuario ? usuario.id : null
            });
        }
    }

    /**
     * Completa el producto_id de los items que solo traen el nombre y devuelve
     * los nombres que no se encuentran en el inventario.
     * @private
     */
    async _resolverProductos(items) {
        const sinInventario = [];
        for (const item of items || []) {
            const cantidad = parseFloat(item.cantidad_devuelta ?? item.cantidad) || 0;
            if (cantidad <= 0 || item.producto_id) continue;
            const nombre = (item.producto_nombre || item.nombre || '').toLowerCase().trim();
            const producto = nombre ? await this.productoRepository.buscarPorNombreExacto(nombre) : null;
            if (producto) item.producto_id = producto.id;
            else sinInventario.push(item.producto_nombre || item.nombre || '(sin nombre)');
        }
        return sinInventario;
    }

    /**
     * Actualiza una devolución
     * @param {number} id - ID de la devolución
     * @param {Object} datos - Datos a actualizar
     * @param {Object} usuario - Usuario que actualiza
     * @returns {Promise<Object>} { success, devolucion, error }
     */
    async actualizar(id, datos, usuario) {
        try {
            const devolucion = await this.devRepository.obtenerPorId(id);
            if (!devolucion) {
                return { success: false, error: 'Devolución no encontrada' };
            }

            if (!devolucion.estaPendiente) {
                return { success: false, error: 'Solo se pueden editar devoluciones pendientes' };
            }

            Object.assign(devolucion, datos);
            devolucion.updated_at = new Date().toISOString();

            const devActualizada = await this.devRepository.actualizar(devolucion);

            return { success: true, devolucion: devActualizada };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Elimina una devolución (solo pendientes)
     * @param {number} id - ID de la devolución
     * @param {Object} usuario - Usuario que elimina
     * @returns {Promise<Object>} { success, error }
     */
    async eliminar(id, usuario) {
        try {
            const devolucion = await this.devRepository.obtenerPorId(id);
            if (!devolucion) {
                return { success: false, error: 'Devolución no encontrada' };
            }

            if (!devolucion.estaPendiente) {
                return { success: false, error: 'Solo se pueden eliminar devoluciones pendientes' };
            }

            await this.devRepository.eliminar(id);

            return { success: true };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }
}

module.exports = DevolucionService;

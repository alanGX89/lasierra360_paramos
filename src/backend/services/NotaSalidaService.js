/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: NOTA DE SALIDA - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Lógica de negocio para Notas de Salida (NS).
 *
 * Flujo:
 * 1. OA es APROBADA
 * 2. Mayerly crea NS basada en OA
 * 3. Se verifican productos en inventario
 * 4. Se despachan los productos
 * 5. Franklin recibe y firma
 *
 * @version 2.0.0 - PostgreSQL (async/await)
 * @date 2026-01-29
 */

const { NotaSalida, ESTADOS_NS } = require('../models/NotaSalida');

class NotaSalidaService {
    /**
     * Constructor
     * @param {NotaSalidaRepository} nsRepository - Repositorio de NS
     * @param {OrdenAplicacionRepository} ordenRepository - Repositorio de OA (opcional)
     * @param {ProductoRepository} productoRepository - Repositorio de productos (opcional)
     */
    constructor(nsRepository, ordenRepository = null, productoRepository = null) {
        this.nsRepository = nsRepository;
        this.ordenRepository = ordenRepository;
        this.productoRepository = productoRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todas las notas de salida
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<NotaSalida[]>}
     */
    async obtenerTodas(filtros = {}) {
        return await this.nsRepository.obtenerTodas(filtros);
    }

    /**
     * Obtiene una nota por ID
     * @param {number} id - ID de la nota
     * @returns {Promise<NotaSalida|null>}
     */
    async obtenerPorId(id) {
        return await this.nsRepository.obtenerPorId(id);
    }

    /**
     * Obtiene una nota por número
     * @param {string} numeroNS - Número de NS
     * @returns {Promise<NotaSalida|null>}
     */
    async obtenerPorNumero(numeroNS) {
        return await this.nsRepository.obtenerPorNumero(numeroNS);
    }

    /**
     * Obtiene notas pendientes de despacho
     * @returns {Promise<NotaSalida[]>}
     */
    async obtenerPendientes() {
        return await this.nsRepository.obtenerPendientes();
    }

    /**
     * Obtiene notas por orden de aplicación
     * @param {number} ordenId - ID de la orden
     * @returns {Promise<NotaSalida[]>}
     */
    async obtenerPorOrden(ordenId) {
        return await this.nsRepository.obtenerPorOrden(ordenId);
    }

    /**
     * Obtiene el próximo número de NS
     * @returns {Promise<Object>}
     */
    async obtenerProximoNumero() {
        return await this.nsRepository.obtenerProximoNumero();
    }

    /**
     * Obtiene estadísticas de notas
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        return await this.nsRepository.obtenerEstadisticas();
    }

    /**
     * Obtiene órdenes aprobadas sin NS
     * @returns {Promise<Array>}
     */
    async obtenerOrdenesParaNS() {
        if (!this.ordenRepository) {
            return [];
        }

        const ordenesAprobadas = await this.ordenRepository.obtenerAprobadas();
        const notasExistentes = await this.nsRepository.obtenerTodas();
        const ordenesConNS = new Set(notasExistentes.map(ns => ns.orden_aplicacion_id));

        return ordenesAprobadas.filter(oa => !ordenesConNS.has(oa.id));
    }

    /**
     * Verifica stock disponible para los productos de una OA
     * @param {number} ordenId - ID de la orden de aplicación
     * @returns {Promise<Object>} { success, productos[], warnings[] }
     */
    async verificarStockParaOrden(ordenId) {
        if (!this.ordenRepository || !this.productoRepository) {
            return { success: false, error: 'Repositorios no disponibles' };
        }

        const orden = await this.ordenRepository.obtenerPorId(ordenId);
        if (!orden) {
            return { success: false, error: 'Orden no encontrada' };
        }

        const productos = [];
        const warnings = [];

        for (const prod of (orden.productos || [])) {
            const nombreProducto = prod.nombre || prod.nombre_producto || '';
            const cantidadRequerida = parseFloat(prod.cantidad_total || prod.cantidadTotal || 0);
            const unidad = prod.unidad || 'L';

            // Buscar producto en inventario por nombre
            const productoInventario = await this._buscarProductoEnInventario(nombreProducto);

            if (productoInventario) {
                const stockDisponible = parseFloat(productoInventario.stock_actual || 0);
                const stockSuficiente = stockDisponible >= cantidadRequerida;

                if (!stockSuficiente) {
                    warnings.push(`${nombreProducto}: stock insuficiente (disponible: ${stockDisponible} ${unidad}, requerido: ${cantidadRequerida} ${unidad})`);
                }

                productos.push({
                    producto_nombre: nombreProducto,
                    producto_id: productoInventario.id,
                    cantidad_solicitada: cantidadRequerida,
                    cantidad_despachada: cantidadRequerida,
                    unidad: unidad,
                    ingrediente_activo: prod.ingrediente_activo || prod.ingredienteActivo || '',
                    dosis: prod.dosis || 0,
                    stock_disponible: stockDisponible,
                    stock_suficiente: stockSuficiente,
                    ingrediente_activo_inventario: productoInventario.ingrediente_activo || '',
                    concentracion: productoInventario.concentracion || '',
                    casa_comercial: productoInventario.casa_comercial || ''
                });
            } else {
                warnings.push(`${nombreProducto}: no encontrado en inventario`);
                productos.push({
                    producto_nombre: nombreProducto,
                    producto_id: null,
                    cantidad_solicitada: cantidadRequerida,
                    cantidad_despachada: cantidadRequerida,
                    unidad: unidad,
                    ingrediente_activo: prod.ingrediente_activo || prod.ingredienteActivo || '',
                    dosis: prod.dosis || 0,
                    stock_disponible: 0,
                    stock_suficiente: false,
                    no_encontrado: true
                });
            }
        }

        return {
            success: true,
            productos,
            warnings,
            orden: {
                numero_orden: orden.numero_orden,
                tecnico: orden.tecnico,
                cultivo: orden.cultivo,
                area_total: orden.area_total
            }
        };
    }

    /**
     * Productos que pueden reemplazar a otro sin stock suficiente: el mismo
     * ingrediente activo de otra casa comercial, con stock. Con `q` busca además
     * por nombre, casa comercial o ingrediente (para cuando el ingrediente no está
     * cargado o se quiere elegir otro).
     * El ingrediente se compara por sus primeras letras porque en el inventario
     * est\u00e1 escrito de varias formas (Abamectin / Abametin / abametina,
     * Thiametoxam / Thiametozam). Si es gen\u00e9rico ("Bacteria") se usa el nombre.
     * @returns {Promise<{ base, mismoIngrediente: Array, comparte: Array, resultados: Array }>}
     */
    async buscarAlternativas(productoId, q) {
        const db = this.nsRepository.db;
        const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase().replace(/[^a-z0-9%+.,]+/g, ' ').trim();
        const GENERICOS = new Set(['', 'no especificada', 'no especificado', 'n a', 'na', 'otro', 'bacteria', 'bacterias', 'hongo', 'bioestimulante']);
        // "Tebuconazole + Carbendazim" \u2192 {tebuc, carbe}
        const claves = (p) => {
            const ia = norm(p.ingrediente_activo);
            const fuente = GENERICOS.has(ia) ? norm(p.nombre).split(' ')[0] : ia;
            return new Set(fuente.split('+').map(s => s.replace(/[^a-z ]/g, ' ').trim().split(/\s+/)[0] || '')
                .filter(w => w.length >= 4).map(w => w.slice(0, 5)));
        };
        const { rows } = await db.query(`
            SELECT p.id, p.nombre, p.ingrediente_activo, p.concentracion, p.formulacion, p.casa_comercial,
                   p.segmento, u.codigo AS unidad, COALESCE(s.stock_total, 0)::float AS stock
            FROM productos p
            LEFT JOIN inventario_stock s ON s.producto_id = p.id
            LEFT JOIN unidades_medida u ON u.id = p.unidad_medida_id
            WHERE p.activo`);
        const id = parseInt(productoId) || null;
        const base = id ? rows.find(r => r.id === id) || null : null;
        const conStock = rows.filter(r => r.stock > 0 && r.id !== id);

        // Mismos ingredientes (todos) o que comparte alguno (el agrónomo decide)
        const mismoIngrediente = [], comparte = [];
        const kb = base ? claves(base) : new Set();
        if (kb.size) {
            for (const r of conStock) {
                const kr = claves(r);
                const comunes = [...kb].filter(k => kr.has(k));
                if (!comunes.length) continue;
                if (comunes.length === kb.size && kr.size === kb.size) mismoIngrediente.push(r);
                else comparte.push({ ...r, ingredientes_en_comun: comunes.length, ingredientes_base: kb.size });
            }
            mismoIngrediente.sort((a, b) => b.stock - a.stock);
            comparte.sort((a, b) => b.ingredientes_en_comun - a.ingredientes_en_comun || b.stock - a.stock);
        }

        let resultados = [];
        const texto = norm(q);
        if (texto.length >= 2) {
            const ya = new Set([...mismoIngrediente, ...comparte].map(r => r.id));
            resultados = conStock
                .filter(r => [r.nombre, r.casa_comercial, r.ingrediente_activo].some(c => norm(c).includes(texto)))
                .filter(r => !ya.has(r.id))
                .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
                .slice(0, 20);
        }
        return { base, mismoIngrediente, comparte: comparte.slice(0, 15), resultados };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CREACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una nota de salida desde una OA aprobada
     * @param {number} ordenId - ID de la orden de aplicación
     * @param {Object} datos - Datos adicionales
     * @param {Object} usuario - Usuario que crea (Mayerly)
     * @returns {Promise<Object>} { success, nota, error }
     */
    async crearDesdeOrden(ordenId, datos, usuario) {
        try {
            // Verificar que existe la orden
            let orden = null;
            if (this.ordenRepository) {
                orden = await this.ordenRepository.obtenerPorId(ordenId);
                if (!orden) {
                    return { success: false, error: 'Orden de aplicación no encontrada' };
                }

                if (orden.estado !== 'aprobada') {
                    return { success: false, error: 'La orden debe estar aprobada para crear NS' };
                }

                // Verificar que no exista ya una NS para esta orden
                const nsExistente = await this.nsRepository.obtenerPorOrden(ordenId);
                if (nsExistente.length > 0) {
                    return { success: false, error: 'Ya existe una nota de salida para esta orden' };
                }
            }

            // Vincular items con productos del inventario
            let items = datos.items || [];
            if (items.length > 0 && this.productoRepository) {
                items = await this._vincularProductosConInventario(items);
            }

            // Crear la nota (el número se genera atómicamente en el repositorio)
            const nota = new NotaSalida({
                orden_aplicacion_id: ordenId,
                numero_oa: datos.numero_oa || (orden ? orden.numero_orden : ''),
                fecha_emision: datos.fecha_emision || new Date().toISOString().split('T')[0],
                despachado_por: usuario.nombre_completo || usuario.username,
                despachado_por_id: usuario.id,
                observaciones: datos.observaciones || '',
                items: items
            });

            // Validar
            const validacion = nota.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            // La NS descuenta el inventario en el momento en que Mayerly la emite:
            // se verifica todo antes de guardarla para no dejar una NS sin stock.
            if (this.productoRepository && items.length > 0) {
                const problema = await this._validarDespacho(nota.items);
                if (problema) return { success: false, ...problema };
            }

            // Guardar y despachar (descuenta stock y pasa a "despachada")
            const notaCreada = await this.nsRepository.crear(nota);
            const despacho = await this.despachar(notaCreada.id, {}, usuario);
            if (!despacho.success) {
                await this.nsRepository.eliminar(notaCreada.id);
                return despacho;
            }

            return { success: true, nota: despacho.nota };

        } catch (error) {
            console.error('Error al crear NS:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Crea una nota de salida directamente
     * @param {Object} datos - Datos de la nota
     * @param {Object} usuario - Usuario que crea
     * @returns {Promise<Object>} { success, nota, error }
     */
    async crear(datos, usuario) {
        try {
            // El número se genera atómicamente en el repositorio
            const nota = new NotaSalida({
                ...datos,
                despachado_por: usuario.nombre_completo || usuario.username,
                despachado_por_id: usuario.id
            });

            // Validar
            const validacion = nota.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            // Verificar stock si hay repositorio de productos
            if (this.productoRepository && nota.items.length > 0) {
                const verificacion = await this._verificarStock(nota.items);
                if (!verificacion.disponible) {
                    return {
                        success: false,
                        error: 'Stock insuficiente',
                        detalles: verificacion.faltantes
                    };
                }
            }

            const notaCreada = await this.nsRepository.crear(nota);

            return { success: true, nota: notaCreada };

        } catch (error) {
            console.error('Error al crear NS:', error.message);
            return { success: false, error: error.message };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE FLUJO DE TRABAJO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Despacha una nota de salida
     * @param {number} id - ID de la nota
     * @param {Object} datos - Datos del despacho (items con cantidades reales, firma)
     * @param {Object} usuario - Usuario que despacha
     * @returns {Promise<Object>} { success, nota, error }
     */
    async despachar(id, datos, usuario) {
        try {
            const nota = await this.nsRepository.obtenerPorId(id);
            if (!nota) {
                return { success: false, error: 'Nota de salida no encontrada' };
            }

            if (!nota.puedeSerDespachada) {
                return { success: false, error: 'La nota no puede ser despachada en su estado actual' };
            }

            // Actualizar items si se proporcionan
            if (datos.items) {
                nota.items = datos.items;
                await this.nsRepository.actualizar(nota);
            }

            // Verificar productos y stock antes de despachar
            if (this.productoRepository && nota.items.length > 0) {
                const problema = await this._validarDespacho(nota.items);
                if (problema) return { success: false, ...problema };

                // Descontar inventario con registro de documento
                await this._descontarInventario(nota.items, id);
            }

            // Actualizar estado
            const notaActualizada = await this.nsRepository.actualizarEstado(id, ESTADOS_NS.DESPACHADA, {
                despachado_por: usuario.nombre_completo || usuario.username,
                despachado_por_id: usuario.id,
                firma_despacho: datos.firma_despacho
            });

            return { success: true, nota: notaActualizada };

        } catch (error) {
            console.error('Error al despachar NS:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Registra la entrega de una nota de salida
     * @param {number} id - ID de la nota
     * @param {Object} datos - Datos de entrega (firma de recepción)
     * @param {Object} usuario - Usuario que recibe (Franklin)
     * @returns {Promise<Object>} { success, nota, error }
     */
    async registrarEntrega(id, datos, usuario) {
        try {
            const nota = await this.nsRepository.obtenerPorId(id);
            if (!nota) {
                return { success: false, error: 'Nota de salida no encontrada' };
            }

            if (!nota.puedeSerEntregada) {
                return { success: false, error: 'La nota no puede ser entregada en su estado actual' };
            }

            const notaActualizada = await this.nsRepository.actualizarEstado(id, ESTADOS_NS.ENTREGADA, {
                recibido_por: usuario.nombre_completo || usuario.username,
                recibido_por_id: usuario.id,
                firma_recepcion: datos.firma_recepcion
            });

            // Avisar a quien ejecuta la orden que ya tiene los productos para aplicar
            if (this.ordenRepository && nota.orden_aplicacion_id) {
                try {
                    const orden = await this.ordenRepository.obtenerPorId(nota.orden_aplicacion_id);
                    const ejecutorId = orden && (orden.auxiliar_id || orden.tecnico_id);
                    if (ejecutorId) {
                        const NotificacionPushService = require('./NotificacionPushService');
                        await NotificacionPushService.enviarAUsuario(ejecutorId, {
                            title: 'Productos entregados para aplicar',
                            body: `${notaActualizada.numero_ns}: ya tienes los productos de la ${orden.numero_orden}. Al terminar, registra el descargo.`,
                            url: '/erp#seguimiento-flujo'
                        });
                    }
                } catch (notifError) {
                    console.warn('No se pudo avisar al ejecutor:', notifError.message);
                }
            }

            return { success: true, nota: notaActualizada };

        } catch (error) {
            console.error('Error al registrar entrega:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Cancela una nota de salida
     * @param {number} id - ID de la nota
     * @param {string} motivo - Motivo de cancelación
     * @param {Object} usuario - Usuario que cancela
     * @returns {Promise<Object>} { success, error }
     */
    async cancelar(id, motivo, usuario) {
        try {
            const nota = await this.nsRepository.obtenerPorId(id);
            if (!nota) {
                return { success: false, error: 'Nota de salida no encontrada' };
            }

            if (nota.estaEntregada) {
                return { success: false, error: 'No se pueden cancelar notas entregadas' };
            }

            // Si ya fue despachada, devolver al inventario
            if (nota.estaDespachada && this.productoRepository) {
                await this._devolverInventario(nota.items, id);
            }

            nota.observaciones = `${nota.observaciones}\n[CANCELADA] ${motivo}`;
            await this.nsRepository.actualizar(nota);
            await this.nsRepository.actualizarEstado(id, ESTADOS_NS.CANCELADA, {});

            return { success: true };

        } catch (error) {
            console.error('Error al cancelar NS:', error.message);
            return { success: false, error: error.message };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS PRIVADOS DE INVENTARIO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Verifica disponibilidad de stock
     * @private
     */
    async _validarDespacho(items) {
        // Se permite despachar más de lo solicitado: en bodega se entrega por
        // envase completo (la OA pide 18 L y salen 25) y el sobrante vuelve con
        // la Devolución. Lo que sí se exige es que cada producto exista en el
        // inventario, si no su salida no se descontaría.
        const sinInventario = [];
        for (const item of items) {
            const despachada = parseFloat(item.cantidad_despachada || item.cantidad || 0);
            if (despachada <= 0 || item.producto_id) continue;
            const producto = await this._buscarProductoEnInventario(item.producto_nombre);
            if (producto) item.producto_id = producto.id;
            else sinInventario.push(item.producto_nombre || '(sin nombre)');
        }
        if (sinInventario.length > 0) {
            return {
                error: `Estos productos no están en el inventario: ${sinInventario.join(', ')}. Créelos o corrija el nombre antes de despachar.`
            };
        }

        const verificacion = await this._verificarStock(items);
        if (!verificacion.disponible) {
            const detalle = verificacion.faltantes.map(f =>
                `${f.producto}: necesita ${f.requerido}, disponible ${f.disponible}`
            ).join('; ');
            return { error: `Stock insuficiente: ${detalle}`, detalles: verificacion.faltantes };
        }
        return null;
    }

    async _verificarStock(items) {
        const faltantes = [];

        for (const item of items) {
            const cantidadRequerida = parseFloat(item.cantidad_despachada || item.cantidad || 0);
            if (cantidadRequerida <= 0) continue;

            let producto = null;
            if (item.producto_id) {
                producto = await this.productoRepository.obtenerPorId(item.producto_id);
            } else if (item.producto_nombre) {
                // Buscar por nombre si no tiene producto_id
                producto = await this._buscarProductoEnInventario(item.producto_nombre);
            }

            if (producto) {
                const stockActual = parseFloat(producto.stock_actual || 0);
                if (stockActual < cantidadRequerida) {
                    faltantes.push({
                        producto: item.producto_nombre || producto.nombre,
                        requerido: cantidadRequerida,
                        disponible: stockActual,
                        unidad: item.unidad || producto.unidad || 'L'
                    });
                }
            } else if (item.producto_nombre) {
                faltantes.push({
                    producto: item.producto_nombre,
                    requerido: cantidadRequerida,
                    disponible: 0,
                    unidad: item.unidad || 'L',
                    no_encontrado: true
                });
            }
        }

        return {
            disponible: faltantes.length === 0,
            faltantes
        };
    }

    /**
     * Descuenta productos del inventario con registro de documento
     * @private
     */
    async _descontarInventario(items, notaSalidaId = null) {
        for (const item of items) {
            const cantidad = parseFloat(item.cantidad_despachada || item.cantidad || 0);
            if (cantidad <= 0) continue;

            let productoId = item.producto_id;

            // Si no tiene producto_id, buscar por nombre
            if (!productoId && item.producto_nombre && this.productoRepository) {
                const producto = await this._buscarProductoEnInventario(item.producto_nombre);
                if (producto) productoId = producto.id;
            }

            if (productoId && this.productoRepository) {
                await this.productoRepository.actualizarStock(productoId, cantidad, 'salida', {
                    motivo: 'Despacho Nota de Salida',
                    documentoTipo: 'NS',
                    documentoId: notaSalidaId
                });
            }
        }
    }

    /**
     * Devuelve productos al inventario
     * @private
     */
    async _devolverInventario(items, notaSalidaId = null) {
        for (const item of items) {
            const cantidad = parseFloat(item.cantidad_despachada || item.cantidad || 0);
            if (cantidad <= 0) continue;

            let productoId = item.producto_id;

            if (!productoId && item.producto_nombre && this.productoRepository) {
                const producto = await this._buscarProductoEnInventario(item.producto_nombre);
                if (producto) productoId = producto.id;
            }

            if (productoId && this.productoRepository) {
                await this.productoRepository.actualizarStock(productoId, cantidad, 'ingreso', {
                    motivo: 'Cancelacion Nota de Salida',
                    documentoTipo: 'NS',
                    documentoId: notaSalidaId
                });
            }
        }
    }

    /**
     * Vincula items del frontend con productos del inventario
     * @private
     */
    async _vincularProductosConInventario(items) {
        const itemsVinculados = [];

        for (const item of items) {
            const nombreProducto = item.producto_nombre || item.nombre || '';
            let productoId = item.producto_id || null;

            // Si no tiene producto_id, buscar en inventario por nombre
            if (!productoId && nombreProducto && this.productoRepository) {
                const producto = await this._buscarProductoEnInventario(nombreProducto);
                if (producto) {
                    productoId = producto.id;
                }
            }

            itemsVinculados.push({
                ...item,
                producto_id: productoId,
                producto_nombre: nombreProducto
            });
        }

        return itemsVinculados;
    }

    /**
     * Busca un producto en inventario por nombre (flexible)
     * @private
     */
    async _buscarProductoEnInventario(nombre) {
        if (!nombre || !this.productoRepository) return null;

        const nombreNorm = nombre.toLowerCase().trim();

        // Intentar busqueda exacta
        let producto = await this.productoRepository.buscarPorNombreExacto(nombreNorm);
        if (producto) return producto;

        // Intentar busqueda parcial
        const resultados = await this.productoRepository.buscar(nombre);
        if (resultados && resultados.length === 1) {
            return resultados[0];
        }

        return null;
    }

    /**
     * Elimina una nota (solo pendientes)
     * @param {number} id - ID de la nota
     * @param {Object} usuario - Usuario que elimina
     * @returns {Promise<Object>} { success, error }
     */
    async eliminar(id, usuario) {
        try {
            const nota = await this.nsRepository.obtenerPorId(id);
            if (!nota) {
                return { success: false, error: 'Nota de salida no encontrada' };
            }

            if (!nota.estaPendiente) {
                return { success: false, error: 'Solo se pueden eliminar notas pendientes' };
            }

            await this.nsRepository.eliminar(id);

            return { success: true };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }
}

module.exports = NotaSalidaService;

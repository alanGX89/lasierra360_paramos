/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: PRODUCTO (INVENTARIO) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Lógica de negocio para gestión de inventario de productos.
 *
 * @version 3.0.0
 * @date 2026-06-22
 */

const { Producto } = require('../models/Producto');

class ProductoService {
    /**
     * Constructor
     * @param {ProductoRepository} productoRepository - Repositorio de productos
     * @param {CargaInventarioRepository} cargaInventarioRepository - Repositorio de cargas
     */
    constructor(productoRepository, cargaInventarioRepository = null) {
        this.productoRepository = productoRepository;
        this.cargaInventarioRepository = cargaInventarioRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CONSULTA DINÁMICOS DESDE BD
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todas las categorías de producto activas en la BD
     * @returns {Promise<Array>}
     */
    async obtenerCategorias() {
        const result = await this.productoRepository.db.query(
            'SELECT * FROM categorias_producto WHERE activo = TRUE ORDER BY nombre ASC'
        );
        return result.rows;
    }

    /**
     * Obtiene todas las unidades de medida activas en la BD
     * @returns {Promise<Array>}
     */
    async obtenerUnidades() {
        const result = await this.productoRepository.db.query(
            'SELECT * FROM unidades_medida WHERE activo = TRUE ORDER BY nombre ASC'
        );
        return result.rows;
    }

    /**
     * Obtiene todas las monedas activas en la BD
     * @returns {Promise<Array>}
     */
    async obtenerMonedas() {
        const result = await this.productoRepository.db.query(
            'SELECT * FROM monedas WHERE activo = TRUE ORDER BY codigo ASC'
        );
        return result.rows;
    }

    /**
     * Obtiene todos los productos
     * @param {boolean} incluirInactivos - Incluir productos inactivos
     * @returns {Promise<Producto[]>}
     */
    async obtenerTodos(incluirInactivos = false) {
        return await this.productoRepository.obtenerTodos(incluirInactivos);
    }

    /**
     * Obtiene un producto por ID
     * @param {number} id - ID del producto
     * @returns {Promise<Producto|null>}
     */
    async obtenerPorId(id) {
        return await this.productoRepository.obtenerPorId(id);
    }

    /**
     * Obtiene un producto por código
     * @param {string} codigo - Código del producto
     * @returns {Promise<Producto|null>}
     */
    async obtenerPorCodigo(codigo) {
        return await this.productoRepository.obtenerPorCodigo(codigo);
    }

    /**
     * Obtiene productos por categoría
     * @param {string} categoria - Categoría del producto
     * @returns {Promise<Producto[]>}
     */
    async obtenerPorCategoria(categoria) {
        return await this.productoRepository.obtenerPorCategoria(categoria);
    }

    /**
     * Busca productos
     * @param {string} termino - Término de búsqueda
     * @returns {Promise<Producto[]>}
     */
    async buscar(termino) {
        return await this.productoRepository.buscar(termino);
    }

    /**
     * Obtiene productos con stock bajo
     * @returns {Promise<Producto[]>}
     */
    async obtenerStockBajo() {
        return await this.productoRepository.obtenerStockBajo();
    }

    /**
     * Obtiene productos próximos a vencer según sus lotes
     * @param {number} dias - Días límite
     * @returns {Promise<Producto[]>}
     */
    async obtenerProximosAVencer(dias = 90) {
        return await this.productoRepository.obtenerProximosAVencer(dias);
    }

    /**
     * Obtiene estadísticas del inventario
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        return await this.productoRepository.obtenerEstadisticas();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CREACIÓN Y ACTUALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un nuevo producto
     * @param {Object} datos - Datos del producto
     * @param {Object} usuario - Usuario que crea
     * @param {boolean} notificar - Si se debe enviar notificación push
     * @returns {Promise<Object>}
     */
    async crear(datos, usuario, notificar = true) {
        try {
            // Conversión de tipos
            if (datos.unidad_medida_id) datos.unidad_medida_id = parseInt(datos.unidad_medida_id);
            if (datos.categoria_id) datos.categoria_id = parseInt(datos.categoria_id);

            const producto = new Producto(datos);

            // Validar
            const validacion = producto.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            // Verificar nombre único
            const existente = await this.productoRepository.buscarPorNombreExacto(producto.nombre_comercial.toLowerCase().trim());
            if (existente) {
                return {
                    success: false,
                    errores: ['Ya existe un producto registrado con ese nombre comercial']
                };
            }

            const productoCreado = await this.productoRepository.crear(producto);

            // Registra automáticamente la casa comercial en su catálogo si es nueva
            // (no altera el producto ni bloquea su creación si esto falla)
            if (productoCreado.casa_comercial) {
                try {
                    const CasaComercialService = require('./CasaComercialService');
                    await CasaComercialService.registrarSiNoExiste(productoCreado.casa_comercial);
                } catch (e) {
                    console.warn('No se pudo registrar la casa comercial en el catálogo:', e.message);
                }
            }

            // Si se especificó un stock inicial, registrar lote de ingreso físico y actualizar consolidado
            const stockInicial = parseFloat(datos.stock_actual || datos.stock_total || 0);
            if (stockInicial > 0) {
                await this.productoRepository.db.query(`
                    INSERT INTO lotes_ingreso (
                        producto_id, cantidad_unidades, capacidad_envase,
                        fecha_vencimiento, ingresado_por_user, estado_contable
                    ) VALUES ($1, $2, 1.00, CURRENT_DATE + INTERVAL '1 year', $3, 'PENDIENTE')
                `, [productoCreado.id, stockInicial, usuario.id]);

                await this.productoRepository.actualizarStock(productoCreado.id, stockInicial, 'ingreso', {
                    motivo: 'Stock inicial en creación de producto',
                    usuarioId: usuario.id
                });
            }

            // Notificar a Ricardo (Gerente)
            if (notificar) {
                try {
                    const NotificacionPushService = require('./NotificacionPushService');
                    await NotificacionPushService.enviarARol('gerente', {
                        title: '🆕 Nuevo Producto Registrado',
                        body: `${usuario.nombre_completo || usuario.username} ha registrado el producto: ${productoCreado.nombre_comercial}.`,
                        url: '/erp/inventario-productos'
                    });
                } catch (notifyError) {
                    console.warn('No se pudo enviar la notificación push:', notifyError.message);
                }
            }

            return { success: true, producto: productoCreado };

        } catch (error) {
            console.error('Error al crear producto:', error.message);
            return { success: false, errores: [error.message] };
        }
    }

    /**
     * Carga masiva básica de productos (Legacy - No recomendada en la nueva estructura)
     */
    async cargaMasiva(productos, usuario) {
        const resultados = { creados: 0, actualizados: 0, errores: [] };
        for (const p of productos) {
            try {
                const res = await this.crear(p, usuario, false);
                if (res.success) resultados.creados++;
                else resultados.errores.push(res.errores);
            } catch (err) {
                resultados.errores.push(err.message);
            }
        }
        return { success: true, ...resultados };
    }

    /**
     * Actualiza un producto
     * @param {number} id - ID del producto
     * @param {Object} datos - Datos a actualizar
     * @param {Object} usuario - Usuario que actualiza
     * @returns {Promise<Object>}
     */
    async actualizar(id, datos, usuario) {
        try {
            const productoExistente = await this.productoRepository.obtenerPorId(id);
            if (!productoExistente) {
                return { success: false, errores: ['Producto no encontrado'] };
            }

            // Conversión de tipos
            if (datos.unidad_medida_id) datos.unidad_medida_id = parseInt(datos.unidad_medida_id);
            if (datos.categoria_id) datos.categoria_id = parseInt(datos.categoria_id);

            // No permitir actualizar stock actual directamente desde aquí
            delete datos.stock_actual;
            delete datos.stock_total;

            Object.assign(productoExistente, datos);

            const validacion = productoExistente.validar();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            const productoActualizado = await this.productoRepository.actualizar(productoExistente);

            if (productoActualizado.casa_comercial) {
                try {
                    const CasaComercialService = require('./CasaComercialService');
                    await CasaComercialService.registrarSiNoExiste(productoActualizado.casa_comercial);
                } catch (e) {
                    console.warn('No se pudo registrar la casa comercial en el catálogo:', e.message);
                }
            }

            return { success: true, producto: productoActualizado };

        } catch (error) {
            console.error('Error al actualizar producto:', error.message);
            return { success: false, errores: [error.message] };
        }
    }

    /**
     * Desactiva un producto
     * @param {number} id - ID del producto
     * @returns {Promise<Object>}
     */
    async desactivar(id) {
        try {
            const producto = await this.productoRepository.obtenerPorId(id);
            if (!producto) return { success: false, error: 'Producto no encontrado' };
            await this.productoRepository.desactivar(id);
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Reactiva un producto
     * @param {number} id - ID del producto
     * @returns {Promise<Object>}
     */
    async reactivar(id) {
        try {
            const producto = await this.productoRepository.obtenerPorId(id);
            if (!producto) return { success: false, error: 'Producto no encontrado' };
            await this.productoRepository.reactivar(id);
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE INVENTARIO Y LOTES (FLUJO FÍSICO / CONTABLE)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene los lotes pendientes de valorización
     * @returns {Promise<Array>}
     */
    async obtenerLotesPendientes() {
        const result = await this.productoRepository.db.query(`
            SELECT 
                li.*,
                p.nombre_comercial AS producto_nombre,
                p.codigo AS producto_codigo,
                u.nombre_completo AS ingresado_por_nombre,
                um.codigo AS unidad_medida
            FROM lotes_ingreso li
            JOIN productos p ON li.producto_id = p.id
            LEFT JOIN usuarios u ON li.ingresado_por_user = u.id
            LEFT JOIN unidades_medida um ON p.unidad_medida_id = um.id
            WHERE li.estado_contable = 'PENDIENTE'
            ORDER BY li.fecha_ingreso DESC
        `);
        return result.rows;
    }

    /**
     * Asigna un precio por unidad de medida a un lote y lo marca como procesado
     * @param {number} loteId - ID del lote
     * @param {number} precioUnidad - Costo por litro o kilogramo
     * @param {number} monedaId - ID de la divisa
     * @param {number} usuarioId - ID del contador
     * @returns {Promise<Object>}
     */
    async valorizarLote(loteId, precioUnidad, monedaId, usuarioId) {
        try {
            const precioVal = parseFloat(precioUnidad);
            if (isNaN(precioVal) || precioVal <= 0) {
                return { success: false, error: 'El precio debe ser mayor a 0' };
            }

            return await this.productoRepository.transaction(async (client) => {
                const loteResult = await client.query(
                    'SELECT * FROM lotes_ingreso WHERE id = $1 FOR UPDATE',
                    [loteId]
                );

                if (loteResult.rows.length === 0) {
                    throw new Error('Lote no encontrado');
                }

                const lote = loteResult.rows[0];
                if (lote.estado_contable === 'PROCESADO') {
                    throw new Error('El lote ya ha sido valorizado');
                }

                // Insertar precio en precios_costos_log
                await client.query(`
                    INSERT INTO precios_costos_log (
                        lote_ingreso_id, precio_unidad_medida, moneda_id, asignado_por_user
                    ) VALUES ($1, $2, $3, $4)
                `, [loteId, precioVal, parseInt(monedaId), usuarioId]);

                // Actualizar lote a PROCESADO
                await client.query(
                    "UPDATE lotes_ingreso SET estado_contable = 'PROCESADO' WHERE id = $1",
                    [loteId]
                );

                return { success: true };
            });
        } catch (error) {
            console.error('Error al valorizar lote:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Ingresa stock a un producto (Registra lote de ingreso físico y suma volumen consolidado)
     * @param {number} id - ID del producto
     * @param {Object} datos - Datos de entrada del lote (cantidad_unidades, capacidad_envase, fecha_vencimiento, etc.)
     * @param {Object} usuario - Usuario que realiza el ingreso
     * @returns {Promise<Object>}
     */
    async ingresarStock(id, datos, usuario) {
        try {
            const { cantidad_unidades, capacidad_envase, fecha_vencimiento, motivo, observaciones } = datos;

            const unidades = parseFloat(cantidad_unidades);
            const capacidad = parseFloat(capacidad_envase);

            if (isNaN(unidades) || unidades <= 0) {
                return { success: false, error: 'La cantidad de envases debe ser mayor a 0' };
            }
            if (isNaN(capacidad) || capacidad <= 0) {
                return { success: false, error: 'La capacidad por envase debe ser mayor a 0' };
            }
            if (!fecha_vencimiento) {
                return { success: false, error: 'La fecha de vencimiento es requerida' };
            }

            const volumenTotal = unidades * capacidad;

            // Registrar en lotes_ingreso
            await this.productoRepository.db.query(`
                INSERT INTO lotes_ingreso (
                    producto_id, cantidad_unidades, capacidad_envase,
                    fecha_vencimiento, ingresado_por_user, estado_contable
                ) VALUES ($1, $2, $3, $4, $5, 'PENDIENTE')
            `, [id, unidades, capacidad, fecha_vencimiento, usuario.id]);

            // Actualizar stock consolidado e insertar movimiento
            const descMotivo = `${motivo || 'Compra'} - Lote Venc: ${fecha_vencimiento}. Obs: ${observaciones || ''}`;
            const productoActualizado = await this.productoRepository.actualizarStock(
                id,
                volumenTotal,
                'ingreso',
                {
                    motivo: descMotivo,
                    usuarioId: usuario.id
                }
            );

            // Notificación push al Gerente
            try {
                const NotificacionPushService = require('./NotificacionPushService');
                await NotificacionPushService.enviarARol('gerente', {
                    title: '📦 Stock Físico Ingresado (Pendiente Valorizar)',
                    body: `${usuario.nombre_completo || usuario.username} ha ingresado ${unidades} envases de ${capacidad} ${productoActualizado.unidad} (${volumenTotal} ${productoActualizado.unidad} totales) de ${productoActualizado.nombre_comercial}.`,
                    url: '/erp/inventario-valorizar',
                    type: 'STOCK_INCOME',
                    data: {
                        productoId: productoActualizado.id,
                        productoNombre: productoActualizado.nombre_comercial,
                        cantidad: volumenTotal,
                        motivo: motivo
                    }
                });
            } catch (notifyError) {
                console.warn('No se pudo enviar la notificación push:', notifyError.message);
            }

            return { success: true, producto: productoActualizado };

        } catch (error) {
            console.error('Error al ingresar stock:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Retira stock de un producto (directamente en litros/kg)
     */
    async retirarStock(id, cantidad, motivo, infoDocumento = {}, usuario) {
        try {
            if (!cantidad || cantidad <= 0) {
                return { success: false, error: 'La cantidad debe ser mayor a 0' };
            }

            const producto = await this.productoRepository.actualizarStock(
                id,
                cantidad,
                'salida',
                {
                    motivo,
                    documentoTipo: infoDocumento.tipo,
                    documentoId: infoDocumento.id,
                    usuarioId: usuario.id
                }
            );

            return { success: true, producto };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Ajusta el stock de un producto (directamente en litros/kg)
     */
    async ajustarStock(id, nuevaCantidad, motivo, usuario) {
        try {
            if (nuevaCantidad < 0) {
                return { success: false, error: 'El stock no puede ser negativo' };
            }

            if (!motivo || motivo.trim().length < 5) {
                return { success: false, error: 'Debe especificar un motivo para el ajuste' };
            }

            const producto = await this.productoRepository.actualizarStock(
                id,
                nuevaCantidad,
                'ajuste',
                {
                    motivo,
                    usuarioId: usuario.id
                }
            );

            return { success: true, producto };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Carga masiva de productos desde Excel (Deshabilitado temporalmente)
     */
    async cargaMasivaDesdeExcel(datos, usuario) {
        return { success: false, error: 'La carga masiva desde Excel se encuentra en desarrollo.' };
    }

    /**
     * Crear producto individual con historial
     */
    async crearProductoIndividual(datos, usuario) {
        try {
            return await this.crear(datos, usuario);
        } catch (error) {
            console.error('Error al crear producto individual:', error.message);
            return { success: false, errores: [error.message] };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // HISTORIAL Y MOVIMIENTOS
    // ═══════════════════════════════════════════════════════════════════════════

    async obtenerMovimientos(productoId, limite = 50) {
        return await this.productoRepository.obtenerMovimientos(productoId, limite);
    }

    async obtenerMovimientosRecientes(limite = 100) {
        return await this.productoRepository.obtenerMovimientosRecientes(limite);
    }

    async obtenerHistorialCargas(filtros = {}, usuario, verTodos = false) {
        if (!this.cargaInventarioRepository) return { cargas: [], total: 0 };
        return await this.cargaInventarioRepository.obtenerHistorial(filtros);
    }

    async obtenerDetalleCarga(id) {
        if (!this.cargaInventarioRepository) return null;
        return await this.cargaInventarioRepository.obtenerPorIdConItems(id);
    }

    async obtenerProductosPorUsuario(usuarioId, filtros = {}) {
        if (!this.cargaInventarioRepository) return [];
        return await this.cargaInventarioRepository.obtenerProductosPorUsuario(usuarioId, filtros);
    }

    /**
     * Obtiene análisis de stock para vista administrativa
     * @returns {Promise<Object>}
     */
    async obtenerAnalisisStock() {
        const estadisticas = await this.productoRepository.obtenerEstadisticas();
        const stockBajo = await this.productoRepository.obtenerStockBajo();
        const proximosVencer = await this.productoRepository.obtenerProximosAVencer(90);
        const vencidos = await this.productoRepository.obtenerVencidos();
        const productos = await this.productoRepository.obtenerTodos(false);

        const porCategoria = {};
        let productosSinPrecio = 0;
        for (const p of productos) {
            const cat = p.categoria || 'otro';
            if (!porCategoria[cat]) {
                porCategoria[cat] = {
                    cantidad: 0,
                    stockTotal: 0,
                    valorTotal: 0
                };
            }
            const valor = (parseFloat(p.stock_actual) || 0) * (parseFloat(p.precio_unitario) || 0);
            porCategoria[cat].cantidad++;
            porCategoria[cat].stockTotal += parseFloat(p.stock_actual) || 0;
            porCategoria[cat].valorTotal += valor;
            if (!(parseFloat(p.precio_unitario) > 0)) productosSinPrecio++;
        }

        const ultimaCarga = this.cargaInventarioRepository
            ? (await this.cargaInventarioRepository.obtenerHistorial({ limite: 1 })).cargas[0] || null
            : null;

        return {
            resumen: estadisticas,
            stockBajo: stockBajo.slice(0, 10),
            proximosVencer: proximosVencer.slice(0, 10),
            vencidos: vencidos.slice(0, 10),
            totalVencidos: vencidos.length,
            porCategoria,
            totalProductos: productos.length,
            productosSinPrecio,
            ultimaCarga
        };
    }
}

module.exports = ProductoService;

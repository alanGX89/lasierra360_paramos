/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: PRODUCTO (INVENTARIO) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones HTTP para gestión de Inventario.
 *
 * @version 3.0.0
 * @date 2026-06-22
 */

class ProductoController {
    /**
     * Constructor
     * @param {ProductoService} productoService - Servicio de productos
     */
    constructor(productoService) {
        this.productoService = productoService;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/inventario/productos
     * Lista todos los productos
     */
    async listar(req, res) {
        try {
            const incluirInactivos = req.query.incluirInactivos === 'true';
            const productos = await this.productoService.obtenerTodos(incluirInactivos);

            return res.json({
                success: true,
                data: productos.map(p => p.toJSON()),
                total: productos.length
            });

        } catch (error) {
            console.error('Error al listar productos:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener productos'
            });
        }
    }

    /**
     * GET /api/inventario/productos/buscar
     * Busca productos por nombre o ingrediente activo
     */
    async buscar(req, res) {
        try {
            const { q } = req.query;

            if (!q || q.length < 2) {
                return res.status(400).json({
                    success: false,
                    error: 'El término de búsqueda debe tener al menos 2 caracteres'
                });
            }

            const productos = await this.productoService.buscar(q);

            return res.json({
                success: true,
                data: productos.map(p => p.toJSON()),
                total: productos.length
            });

        } catch (error) {
            console.error('Error al buscar productos:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al buscar productos'
            });
        }
    }

    /**
     * GET /api/inventario/productos/stock-bajo
     * Lista productos con stock bajo
     */
    async listarStockBajo(req, res) {
        try {
            const productos = await this.productoService.obtenerStockBajo();

            return res.json({
                success: true,
                data: productos.map(p => p.toJSON()),
                total: productos.length
            });

        } catch (error) {
            console.error('Error al listar stock bajo:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener productos con stock bajo'
            });
        }
    }

    /**
     * GET /api/inventario/productos/proximos-vencer
     * Lista productos próximos a vencer según lotes
     */
    async listarProximosVencer(req, res) {
        try {
            const dias = parseInt(req.query.dias) || 90;
            const productos = await this.productoService.obtenerProximosAVencer(dias);

            return res.json({
                success: true,
                data: productos.map(p => p.toJSON()),
                total: productos.length
            });

        } catch (error) {
            console.error('Error al listar próximos a vencer:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener productos próximos a vencer'
            });
        }
    }

    /**
     * GET /api/inventario/productos/categoria/:categoria
     * Lista productos por categoría
     */
    async listarPorCategoria(req, res) {
        try {
            const { categoria } = req.params;
            const productos = await this.productoService.obtenerPorCategoria(categoria);

            return res.json({
                success: true,
                data: productos.map(p => p.toJSON()),
                total: productos.length
            });

        } catch (error) {
            console.error('Error al listar por categoría:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener productos'
            });
        }
    }

    /**
     * GET /api/inventario/estadisticas
     * Obtiene estadísticas del inventario
     */
    async estadisticas(req, res) {
        try {
            const stats = await this.productoService.obtenerEstadisticas();

            return res.json({
                success: true,
                data: stats
            });

        } catch (error) {
            console.error('Error al obtener estadísticas:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener estadísticas'
            });
        }
    }

    /**
     * GET /api/inventario/categorias
     * Lista las categorías disponibles en la BD
     */
    async listarCategorias(req, res) {
        try {
            const categorias = await this.productoService.obtenerCategorias();

            return res.json({
                success: true,
                data: categorias
            });

        } catch (error) {
            return res.status(500).json({
                success: false,
                error: 'Error al obtener categorías'
            });
        }
    }

    /**
     * GET /api/inventario/unidades
     * Lista las unidades disponibles en la BD
     */
    async listarUnidades(req, res) {
        try {
            const unidades = await this.productoService.obtenerUnidades();

            return res.json({
                success: true,
                data: unidades
            });

        } catch (error) {
            return res.status(500).json({
                success: false,
                error: 'Error al obtener unidades'
            });
        }
    }

    /**
     * GET /api/inventario/monedas
     * Lista las divisas disponibles en la BD
     */
    async listarMonedas(req, res) {
        try {
            const monedas = await this.productoService.obtenerMonedas();

            return res.json({
                success: true,
                data: monedas
            });

        } catch (error) {
            return res.status(500).json({
                success: false,
                error: 'Error al obtener monedas'
            });
        }
    }

    /**
     * GET /api/inventario/productos/:id
     * Obtiene un producto por ID
     */
    async obtenerPorId(req, res) {
        try {
            const { id } = req.params;
            const producto = await this.productoService.obtenerPorId(parseInt(id));

            if (!producto) {
                return res.status(404).json({
                    success: false,
                    error: 'Producto no encontrado'
                });
            }

            return res.json({
                success: true,
                data: producto.toJSON()
            });

        } catch (error) {
            console.error('Error al obtener producto:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener producto'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CREACIÓN/ACTUALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/inventario/productos
     * Crea un nuevo producto
     */
    async crear(req, res) {
        try {
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.productoService.crear(req.body, usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            console.log(`✓ Producto "${resultado.producto.nombre_comercial}" creado por ${usuario.username}`);

            return res.status(201).json({
                success: true,
                message: 'Producto creado exitosamente',
                data: resultado.producto.toJSON()
            });

        } catch (error) {
            console.error('Error al crear producto:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al crear producto'
            });
        }
    }

    /**
     * PUT /api/inventario/productos/:id
     * Actualiza un producto
     */
    async actualizar(req, res) {
        try {
            const { id } = req.params;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.productoService.actualizar(parseInt(id), req.body, usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            return res.json({
                success: true,
                message: 'Producto actualizado exitosamente',
                data: resultado.producto.toJSON()
            });

        } catch (error) {
            console.error('Error al actualizar producto:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al actualizar producto'
            });
        }
    }

    /**
     * DELETE /api/inventario/productos/:id
     * Desactiva un producto
     */
    async desactivar(req, res) {
        try {
            const { id } = req.params;
            const resultado = await this.productoService.desactivar(parseInt(id));

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            return res.json({
                success: true,
                message: 'Producto desactivado'
            });

        } catch (error) {
            console.error('Error al desactivar producto:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al desactivar producto'
            });
        }
    }

    /**
     * POST /api/inventario/productos/:id/reactivar
     * Reactiva un producto
     */
    async reactivar(req, res) {
        try {
            const { id } = req.params;
            const resultado = await this.productoService.reactivar(parseInt(id));

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            return res.json({
                success: true,
                message: 'Producto reactivado'
            });

        } catch (error) {
            console.error('Error al reactivar producto:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al reactivar producto'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE INVENTARIO (STOCK Y LOTES)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/inventario/productos/:id/ingreso
     * Registra un ingreso físico de lote al producto
     */
    async ingresarStock(req, res) {
        try {
            const { id } = req.params;
            const usuario = {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto
            };

            const resultado = await this.productoService.ingresarStock(
                parseInt(id),
                req.body,
                usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            return res.json({
                success: true,
                message: 'Ingreso físico de stock registrado con éxito',
                data: resultado.producto.toJSON()
            });

        } catch (error) {
            console.error('Error al ingresar stock:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al ingresar stock'
            });
        }
    }

    /**
     * GET /api/inventario/lotes/pendientes
     * Obtiene los lotes que requieren valorización
     */
    async listarLotesPendientes(req, res) {
        try {
            const lotes = await this.productoService.obtenerLotesPendientes();
            return res.json({
                success: true,
                data: lotes
            });
        } catch (error) {
            console.error('Error al obtener lotes pendientes:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener lotes pendientes'
            });
        }
    }

    /**
     * POST /api/inventario/lotes/:id/valorizar
     * Asigna precios por unidad de medida a un lote pendiente
     */
    async valorizarLote(req, res) {
        try {
            const { id } = req.params;
            const { precio, monedaId } = req.body;
            const usuarioId = req.session.userId;

            const resultado = await this.productoService.valorizarLote(
                parseInt(id),
                precio,
                monedaId,
                usuarioId
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            return res.json({
                success: true,
                message: 'Lote valorizado con éxito'
            });

        } catch (error) {
            console.error('Error al valorizar lote:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al procesar la valorización'
            });
        }
    }

    /**
     * POST /api/inventario/productos/:id/salida
     * Retira stock de un producto
     */
    async retirarStock(req, res) {
        try {
            const { id } = req.params;
            const { cantidad, motivo, documentoTipo, documentoId } = req.body;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.productoService.retirarStock(
                parseInt(id),
                parseFloat(cantidad),
                motivo,
                { tipo: documentoTipo, id: documentoId },
                usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            return res.json({
                success: true,
                message: 'Stock retirado exitosamente',
                data: resultado.producto.toJSON()
            });

        } catch (error) {
            console.error('Error al retirar stock:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al retirar stock'
            });
        }
    }

    /**
     * POST /api/inventario/productos/:id/ajuste
     * Ajusta el stock de un producto
     */
    async ajustarStock(req, res) {
        try {
            const { id } = req.params;
            const { cantidad, motivo } = req.body;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.productoService.ajustarStock(
                parseInt(id),
                parseFloat(cantidad),
                motivo,
                usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            return res.json({
                success: true,
                message: 'Stock ajustado exitosamente',
                data: resultado.producto.toJSON()
            });

        } catch (error) {
            console.error('Error al ajustar stock:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al ajustar stock'
            });
        }
    }

    /**
     * POST /api/inventario/carga-masiva
     * Carga masiva de productos (Legacy)
     */
    async cargaMasiva(req, res) {
        try {
            const { productos } = req.body;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            if (!productos || !Array.isArray(productos) || productos.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'Debe proporcionar un array de productos'
                });
            }

            const resultado = await this.productoService.cargaMasiva(productos, usuario);

            return res.json({
                success: resultado.success,
                message: `Creados: ${resultado.creados}, Actualizados: ${resultado.actualizados}`,
                data: resultado
            });

        } catch (error) {
            console.error('Error en carga masiva:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error en carga masiva'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE MOVIMIENTOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/inventario/movimientos
     * Lista movimientos recientes
     */
    async listarMovimientos(req, res) {
        try {
            const limite = parseInt(req.query.limite) || 100;
            const movimientos = await this.productoService.obtenerMovimientosRecientes(limite);

            return res.json({
                success: true,
                data: movimientos,
                total: movimientos.length
            });

        } catch (error) {
            console.error('Error al listar movimientos:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener movimientos'
            });
        }
    }

    /**
     * GET /api/inventario/productos/:id/movimientos
     * Lista movimientos de un producto
     */
    async listarMovimientosProducto(req, res) {
        try {
            const { id } = req.params;
            const limite = parseInt(req.query.limite) || 50;
            const movimientos = await this.productoService.obtenerMovimientos(parseInt(id), limite);

            return res.json({
                success: true,
                data: movimientos,
                total: movimientos.length
            });

        } catch (error) {
            console.error('Error al listar movimientos:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener movimientos'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CARGA DESDE EXCEL E HISTORIAL
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/inventario/carga-excel
     * Carga masiva de productos desde Excel (Temporalmente en desarrollo)
     */
    async cargaDesdeExcel(req, res) {
        try {
            const { productos, archivoNombre } = req.body;
            const usuario = {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto
            };

            const resultado = await this.productoService.cargaMasivaDesdeExcel(
                { productos, archivoNombre },
                usuario
            );

            return res.status(400).json({
                success: false,
                error: resultado.error
            });

        } catch (error) {
            console.error('Error en carga desde Excel:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al procesar carga desde Excel'
            });
        }
    }

    /**
     * POST /api/inventario/producto-individual
     * Crea un producto individual con historial
     */
    async crearProductoIndividual(req, res) {
        try {
            const usuario = {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto
            };

            const resultado = await this.productoService.crearProductoIndividual(req.body, usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            console.log(`✓ Producto individual "${resultado.producto.nombre_comercial}" creado por ${usuario.username}`);

            return res.status(201).json({
                success: true,
                message: 'Producto creado exitosamente',
                data: resultado.producto.toJSON()
            });

        } catch (error) {
            console.error('Error al crear producto individual:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al crear producto'
            });
        }
    }

    /**
     * GET /api/inventario/historial-cargas
     * Lista el historial de cargas de inventario
     */
    async obtenerHistorialCargas(req, res) {
        try {
            const usuario = {
                id: req.session.userId,
                rol: req.session.rol
            };

            const filtros = {
                tipo_carga: req.query.tipo,
                fecha_desde: req.query.fechaDesde,
                fecha_hasta: req.query.fechaHasta,
                limite: parseInt(req.query.limite) || 50,
                offset: parseInt(req.query.offset) || 0
            };

            const verTodos = usuario.rol === 'gerente';

            const resultado = await this.productoService.obtenerHistorialCargas(filtros, usuario, verTodos);

            return res.json({
                success: true,
                data: resultado.cargas,
                total: resultado.total,
                limite: resultado.limite,
                offset: resultado.offset
            });

        } catch (error) {
            console.error('Error al obtener historial:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener historial de cargas'
            });
        }
    }

    /**
     * GET /api/inventario/historial-cargas/:id
     * Obtiene el detalle de una carga específica
     */
    async obtenerDetalleCarga(req, res) {
        try {
            const { id } = req.params;

            const carga = await this.productoService.obtenerDetalleCarga(parseInt(id));

            if (!carga) {
                return res.status(404).json({
                    success: false,
                    error: 'Carga no encontrada'
                });
            }

            return res.json({
                success: true,
                data: carga
            });

        } catch (error) {
            console.error('Error al obtener detalle de carga:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener detalle de carga'
            });
        }
    }

    /**
     * GET /api/inventario/productos-usuario/:usuarioId
     * Obtiene productos agregados por un usuario específico
     */
    async obtenerProductosPorUsuario(req, res) {
        try {
            const { usuarioId } = req.params;

            const filtros = {
                fecha_desde: req.query.fechaDesde,
                fecha_hasta: req.query.fechaHasta,
                limite: parseInt(req.query.limite) || 100
            };

            const productos = await this.productoService.obtenerProductosPorUsuario(
                parseInt(usuarioId),
                filtros
            );

            return res.json({
                success: true,
                data: productos,
                total: productos.length
            });

        } catch (error) {
            console.error('Error al obtener productos por usuario:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener productos'
            });
        }
    }

    /**
     * GET /api/inventario/analisis
     * Obtiene análisis de stock para vista administrativa
     */
    async obtenerAnalisisStock(req, res) {
        try {
            const analisis = await this.productoService.obtenerAnalisisStock();

            return res.json({
                success: true,
                data: analisis
            });

        } catch (error) {
            console.error('Error al obtener análisis:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener análisis de stock'
            });
        }
    }
}

module.exports = ProductoController;

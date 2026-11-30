/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: NOTA DE SALIDA - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones HTTP para Notas de Salida (NS).
 * Usuario principal: Mayerly (administrativa)
 *
 * @version 1.1.0 - Fix async/await
 * @date 2026-02-08
 */

class NotaSalidaController {
    /**
     * Constructor
     * @param {NotaSalidaService} nsService - Servicio de NS
     */
    constructor(nsService) {
        this.nsService = nsService;

        // Bind de métodos para mantener contexto
        this.obtenerTodas = this.obtenerTodas.bind(this);
        this.obtenerPorId = this.obtenerPorId.bind(this);
        this.obtenerPendientes = this.obtenerPendientes.bind(this);
        this.obtenerPorOrden = this.obtenerPorOrden.bind(this);
        this.obtenerOrdenesParaNS = this.obtenerOrdenesParaNS.bind(this);
        this.obtenerProximoNumero = this.obtenerProximoNumero.bind(this);
        this.obtenerEstadisticas = this.obtenerEstadisticas.bind(this);
        this.verificarStock = this.verificarStock.bind(this);
        this.alternativas = this.alternativas.bind(this);
        this.crear = this.crear.bind(this);
        this.crearDesdeOrden = this.crearDesdeOrden.bind(this);
        this.despachar = this.despachar.bind(this);
        this.registrarEntrega = this.registrarEntrega.bind(this);
        this.cancelar = this.cancelar.bind(this);
        this.eliminar = this.eliminar.bind(this);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/notas-salida
     * Obtiene todas las notas de salida
     */
    async obtenerTodas(req, res) {
        try {
            const filtros = {
                estado: req.query.estado,
                orden_aplicacion_id: req.query.orden_id,
                fecha_desde: req.query.fecha_desde,
                fecha_hasta: req.query.fecha_hasta
            };

            // tecnico_agronomo solo ve NS de OA que él creó
            const rolSesion = req.session?.user?.rol || req.session?.rol;
            if (rolSesion === 'tecnico_agronomo' || rolSesion === 'encargado_agronomo' || rolSesion === 'auxiliar_agronomo' || rolSesion === 'tecnico') {
                filtros.tecnico_id = req.session?.user?.id || req.session?.userId;
            }

            const notas = await this.nsService.obtenerTodas(filtros);

            res.json({
                success: true,
                data: notas.map(n => n.toJSON ? n.toJSON() : n),
                total: notas.length
            });

        } catch (error) {
            console.error('Error al obtener notas:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener notas de salida'
            });
        }
    }

    /**
     * GET /api/notas-salida/:id
     * Obtiene una nota por ID
     */
    async obtenerPorId(req, res) {
        try {
            const nota = await this.nsService.obtenerPorId(parseInt(req.params.id));

            if (!nota) {
                return res.status(404).json({
                    success: false,
                    error: 'Nota de salida no encontrada'
                });
            }

            res.json({
                success: true,
                data: nota.toJSON ? nota.toJSON() : nota
            });

        } catch (error) {
            console.error('Error al obtener nota:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener nota de salida'
            });
        }
    }

    /**
     * GET /api/notas-salida/pendientes
     * Obtiene notas pendientes de despacho
     */
    async obtenerPendientes(req, res) {
        try {
            const notas = await this.nsService.obtenerPendientes();

            res.json({
                success: true,
                data: notas.map(n => n.toJSON ? n.toJSON() : n),
                total: notas.length
            });

        } catch (error) {
            console.error('Error al obtener pendientes:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener notas pendientes'
            });
        }
    }

    /**
     * GET /api/notas-salida/por-orden/:ordenId
     * Obtiene notas por orden de aplicación
     */
    async obtenerPorOrden(req, res) {
        try {
            const notas = await this.nsService.obtenerPorOrden(parseInt(req.params.ordenId));

            res.json({
                success: true,
                data: notas.map(n => n.toJSON ? n.toJSON() : n),
                total: notas.length
            });

        } catch (error) {
            console.error('Error al obtener notas por orden:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener notas de la orden'
            });
        }
    }

    /**
     * GET /api/notas-salida/ordenes-disponibles
     * Obtiene órdenes aprobadas sin NS
     */
    async obtenerOrdenesParaNS(req, res) {
        try {
            const ordenes = await this.nsService.obtenerOrdenesParaNS();

            res.json({
                success: true,
                data: ordenes.map(o => o.toJSON ? o.toJSON() : o),
                total: ordenes.length
            });

        } catch (error) {
            console.error('Error al obtener órdenes:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener órdenes disponibles'
            });
        }
    }

    /**
     * GET /api/notas-salida/proximo-numero
     * Obtiene el próximo número de NS
     */
    async obtenerProximoNumero(req, res) {
        try {
            const resultado = await this.nsService.obtenerProximoNumero();

            res.json({
                success: true,
                data: resultado
            });

        } catch (error) {
            console.error('Error al obtener próximo número:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener próximo número'
            });
        }
    }

    /**
     * GET /api/notas-salida/estadisticas
     * Obtiene estadísticas de notas
     */
    async obtenerEstadisticas(req, res) {
        try {
            const stats = await this.nsService.obtenerEstadisticas();

            res.json({
                success: true,
                data: stats
            });

        } catch (error) {
            console.error('Error al obtener estadísticas:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener estadísticas'
            });
        }
    }

    /**
     * GET /api/notas-salida/alternativas?producto_id=&q=
     * Otro producto con el mismo ingrediente activo (otra casa comercial) y stock
     */
    async alternativas(req, res) {
        try {
            const data = await this.nsService.buscarAlternativas(req.query.producto_id, req.query.q);
            res.json({ success: true, data });
        } catch (error) {
            console.error('Error buscando alternativas:', error.message);
            res.status(500).json({ success: false, error: 'No se pudieron buscar alternativas' });
        }
    }

    /**
     * GET /api/notas-salida/verificar-stock/:ordenId
     * Verifica stock disponible para los productos de una OA
     */
    async verificarStock(req, res) {
        try {
            const resultado = await this.nsService.verificarStockParaOrden(
                parseInt(req.params.ordenId)
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            res.json({
                success: true,
                data: {
                    productos: resultado.productos,
                    warnings: resultado.warnings,
                    orden: resultado.orden
                }
            });

        } catch (error) {
            console.error('Error al verificar stock:', error);
            res.status(500).json({
                success: false,
                error: 'Error al verificar stock'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CREACIÓN Y MODIFICACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/notas-salida
     * Crea una nueva nota de salida
     */
    async crear(req, res) {
        try {
            const resultado = await this.nsService.crear(req.body, req.usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error,
                    errores: resultado.errores
                });
            }

            res.status(201).json({
                success: true,
                message: 'Nota de salida creada exitosamente',
                data: resultado.nota.toJSON ? resultado.nota.toJSON() : resultado.nota
            });

        } catch (error) {
            console.error('Error al crear nota:', error);
            res.status(500).json({
                success: false,
                error: 'Error al crear nota de salida'
            });
        }
    }

    /**
     * POST /api/notas-salida/desde-orden/:ordenId
     * Crea una NS desde una OA aprobada
     */
    async crearDesdeOrden(req, res) {
        try {
            const resultado = await this.nsService.crearDesdeOrden(
                parseInt(req.params.ordenId),
                req.body,
                req.usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error,
                    errores: resultado.errores
                });
            }

            res.status(201).json({
                success: true,
                message: 'Nota de salida creada desde orden',
                data: resultado.nota.toJSON ? resultado.nota.toJSON() : resultado.nota
            });

        } catch (error) {
            console.error('Error al crear nota desde orden:', error);
            res.status(500).json({
                success: false,
                error: 'Error al crear nota desde orden'
            });
        }
    }

    /**
     * POST /api/notas-salida/:id/despachar
     * Despacha una nota de salida
     */
    async despachar(req, res) {
        try {
            const resultado = await this.nsService.despachar(
                parseInt(req.params.id),
                req.body,
                req.usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            res.json({
                success: true,
                message: 'Nota despachada exitosamente',
                data: resultado.nota.toJSON ? resultado.nota.toJSON() : resultado.nota
            });

        } catch (error) {
            console.error('Error al despachar nota:', error);
            res.status(500).json({
                success: false,
                error: 'Error al despachar nota'
            });
        }
    }

    /**
     * POST /api/notas-salida/:id/entregar
     * Registra la entrega de una NS
     */
    async registrarEntrega(req, res) {
        try {
            const resultado = await this.nsService.registrarEntrega(
                parseInt(req.params.id),
                req.body,
                req.usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            res.json({
                success: true,
                message: 'Entrega registrada exitosamente',
                data: resultado.nota.toJSON ? resultado.nota.toJSON() : resultado.nota
            });

        } catch (error) {
            console.error('Error al registrar entrega:', error);
            res.status(500).json({
                success: false,
                error: 'Error al registrar entrega'
            });
        }
    }

    /**
     * POST /api/notas-salida/:id/cancelar
     * Cancela una nota de salida
     */
    async cancelar(req, res) {
        try {
            const { motivo } = req.body;

            if (!motivo) {
                return res.status(400).json({
                    success: false,
                    error: 'Debe especificar el motivo de cancelación'
                });
            }

            const resultado = await this.nsService.cancelar(
                parseInt(req.params.id),
                motivo,
                req.usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            res.json({
                success: true,
                message: 'Nota cancelada exitosamente'
            });

        } catch (error) {
            console.error('Error al cancelar nota:', error);
            res.status(500).json({
                success: false,
                error: 'Error al cancelar nota'
            });
        }
    }

    /**
     * DELETE /api/notas-salida/:id
     * Elimina una nota (solo pendientes)
     */
    async eliminar(req, res) {
        try {
            const resultado = await this.nsService.eliminar(
                parseInt(req.params.id),
                req.usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            res.json({
                success: true,
                message: 'Nota eliminada exitosamente'
            });

        } catch (error) {
            console.error('Error al eliminar nota:', error);
            res.status(500).json({
                success: false,
                error: 'Error al eliminar nota'
            });
        }
    }
}

module.exports = NotaSalidaController;

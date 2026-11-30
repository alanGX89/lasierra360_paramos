/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: DESCARGO DE AGROQUÍMICOS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones HTTP para Descargos de Agroquímicos (DA).
 * Usuario principal: Franklin (técnico)
 *
 * @version 1.0.0
 * @date 2026-01-29
 */

class DescargoController {
    /**
     * Constructor
     * @param {DescargoService} daService - Servicio de descargos
     */
    constructor(daService) {
        this.daService = daService;

        // Bind de métodos
        this.obtenerTodos = this.obtenerTodos.bind(this);
        this.obtenerPorId = this.obtenerPorId.bind(this);
        this.obtenerBorradores = this.obtenerBorradores.bind(this);
        this.obtenerPorTecnico = this.obtenerPorTecnico.bind(this);
        this.obtenerOrdenesParaDA = this.obtenerOrdenesParaDA.bind(this);
        this.obtenerResumenProductos = this.obtenerResumenProductos.bind(this);
        this.obtenerProximoNumero = this.obtenerProximoNumero.bind(this);
        this.obtenerEstadisticas = this.obtenerEstadisticas.bind(this);
        this.crear = this.crear.bind(this);
        this.crearDesdeOrden = this.crearDesdeOrden.bind(this);
        this.actualizar = this.actualizar.bind(this);
        this.registrar = this.registrar.bind(this);
        this.validar = this.validar.bind(this);
        this.registrarYValidar = this.registrarYValidar.bind(this);
        this.rechazar = this.rechazar.bind(this);
        this.aprobarGerente = this.aprobarGerente.bind(this);
        this.eliminar = this.eliminar.bind(this);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/descargos
     */
    async obtenerTodos(req, res) {
        try {
            const filtros = {
                estado: req.query.estado,
                orden_aplicacion_id: req.query.orden_id,
                ejecutado_por_id: req.query.tecnico_id,
                fecha_desde: req.query.fecha_desde,
                fecha_hasta: req.query.fecha_hasta
            };

            const descargos = await this.daService.obtenerTodos(filtros);

            res.json({
                success: true,
                data: descargos.map(d => d.toJSON()),
                total: descargos.length
            });

        } catch (error) {
            console.error('Error al obtener descargos:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener descargos'
            });
        }
    }

    /**
     * GET /api/descargos/:id
     */
    async obtenerPorId(req, res) {
        try {
            const descargo = await this.daService.obtenerPorId(parseInt(req.params.id));

            if (!descargo) {
                return res.status(404).json({
                    success: false,
                    error: 'Descargo no encontrado'
                });
            }

            res.json({
                success: true,
                data: descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al obtener descargo:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener descargo'
            });
        }
    }

    /**
     * GET /api/descargos/borradores
     */
    async obtenerBorradores(req, res) {
        try {
            const descargos = await this.daService.obtenerBorradores();

            res.json({
                success: true,
                data: descargos.map(d => d.toJSON()),
                total: descargos.length
            });

        } catch (error) {
            console.error('Error al obtener borradores:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener borradores'
            });
        }
    }

    /**
     * GET /api/descargos/mis-descargos
     */
    async obtenerPorTecnico(req, res) {
        try {
            const tecnicoId = req.usuario.id;
            const descargos = await this.daService.obtenerPorTecnico(tecnicoId);

            res.json({
                success: true,
                data: descargos.map(d => d.toJSON()),
                total: descargos.length
            });

        } catch (error) {
            console.error('Error al obtener descargos del técnico:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener descargos'
            });
        }
    }

    /**
     * GET /api/descargos/ordenes-disponibles
     */
    async obtenerOrdenesParaDA(req, res) {
        try {
            // Quien ve todas las órdenes (gerente, administración) ve todas;
            // el técnico/auxiliar solo las que le toca ejecutar
            const { tienePermiso, PERMISOS } = require('../config/roles');
            const veTodas = tienePermiso(req.session.rol, PERMISOS.OA_VER_TODAS);
            const ordenes = await this.daService.obtenerOrdenesParaDA(veTodas ? null : req.usuario);

            res.json({
                success: true,
                data: ordenes.map(o => {
                    const json = o.toJSON ? o.toJSON() : o;
                    if (o.descargo_rechazado) json.descargo_rechazado = o.descargo_rechazado;
                    return json;
                }),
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
     * GET /api/descargos/resumen-productos/:ordenId
     */
    async obtenerResumenProductos(req, res) {
        try {
            const resumen = await this.daService.obtenerResumenProductos(
                parseInt(req.params.ordenId)
            );

            res.json({
                success: true,
                data: resumen
            });

        } catch (error) {
            console.error('Error al obtener resumen:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener resumen de productos'
            });
        }
    }

    /**
     * GET /api/descargos/proximo-numero
     */
    async obtenerProximoNumero(req, res) {
        try {
            const resultado = await this.daService.obtenerProximoNumero();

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
     * GET /api/descargos/estadisticas
     */
    async obtenerEstadisticas(req, res) {
        try {
            const stats = await this.daService.obtenerEstadisticas();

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

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CREACIÓN Y MODIFICACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/descargos
     */
    async crear(req, res) {
        try {
            const resultado = await this.daService.crear(req.body, req.usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            res.status(201).json({
                success: true,
                message: 'Descargo creado exitosamente',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al crear descargo:', error);
            res.status(500).json({
                success: false,
                error: 'Error al crear descargo'
            });
        }
    }

    /**
     * POST /api/descargos/desde-orden/:ordenId
     */
    async crearDesdeOrden(req, res) {
        try {
            const resultado = await this.daService.crearDesdeOrden(
                parseInt(req.params.ordenId),
                req.body,
                req.usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            res.status(201).json({
                success: true,
                message: 'Descargo creado desde orden',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al crear descargo desde orden:', error);
            res.status(500).json({
                success: false,
                error: 'Error al crear descargo'
            });
        }
    }

    /**
     * PUT /api/descargos/:id
     */
    async actualizar(req, res) {
        try {
            const resultado = await this.daService.actualizar(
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
                message: 'Descargo actualizado',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al actualizar descargo:', error);
            res.status(500).json({
                success: false,
                error: 'Error al actualizar descargo'
            });
        }
    }

    /**
     * POST /api/descargos/:id/registrar
     */
    async registrar(req, res) {
        try {
            const resultado = await this.daService.registrar(
                parseInt(req.params.id),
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

            res.json({
                success: true,
                message: 'Descargo registrado',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al registrar descargo:', error);
            res.status(500).json({
                success: false,
                error: 'Error al registrar descargo'
            });
        }
    }

    /**
     * POST /api/descargos/:id/validar
     */
    async validar(req, res) {
        try {
            const resultado = await this.daService.validar(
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
                message: 'Descargo validado - Orden cerrada',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al validar descargo:', error);
            res.status(500).json({
                success: false,
                error: 'Error al validar descargo'
            });
        }
    }

    /**
     * POST /api/descargos/:id/rechazar
     * Body: { motivo: string }
     */
    async rechazar(req, res) {
        try {
            const resultado = await this.daService.rechazar(
                parseInt(req.params.id),
                req.body.motivo,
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
                message: 'Descargo devuelto al técnico para corrección',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al rechazar descargo:', error);
            res.status(500).json({
                success: false,
                error: 'Error al rechazar descargo'
            });
        }
    }

    /**
     * POST /api/descargos/:id/registrar-y-validar
     */
    async registrarYValidar(req, res) {
        try {
            const resultado = await this.daService.registrarYValidar(
                parseInt(req.params.id),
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

            res.json({
                success: true,
                message: 'Descargo registrado y validado',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al registrar y validar:', error);
            res.status(500).json({
                success: false,
                error: 'Error al registrar y validar descargo'
            });
        }
    }

    /**
     * DELETE /api/descargos/:id
     */
    async eliminar(req, res) {
        try {
            const resultado = await this.daService.eliminar(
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
                message: 'Descargo eliminado'
            });

        } catch (error) {
            console.error('Error al eliminar descargo:', error);
            res.status(500).json({
                success: false,
                error: 'Error al eliminar descargo'
            });
        }
    }
    /**
     * POST /api/descargos/:id/aprobar-gerente
     * Ricardo aprueba el descargo completo del flujo
     */
    async aprobarGerente(req, res) {
        try {
            const resultado = await this.daService.aprobarPorGerente(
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
                message: 'Descargo aprobado por gerencia - Flujo completado',
                data: resultado.descargo.toJSON()
            });

        } catch (error) {
            console.error('Error al aprobar descargo por gerente:', error);
            res.status(500).json({
                success: false,
                error: 'Error al aprobar descargo'
            });
        }
    }
}

module.exports = DescargoController;

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: DEVOLUCIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones HTTP para Devoluciones (DEV).
 * - Franklin crea devoluciones
 * - Mayerly aprueba/rechaza/procesa
 *
 * @version 1.0.0
 * @date 2026-01-29
 */

class DevolucionController {
    /**
     * Constructor
     * @param {DevolucionService} devService - Servicio de devoluciones
     */
    constructor(devService) {
        this.devService = devService;

        // Bind de métodos
        this.obtenerTodas = this.obtenerTodas.bind(this);
        this.obtenerPorId = this.obtenerPorId.bind(this);
        this.obtenerPendientes = this.obtenerPendientes.bind(this);
        this.obtenerPorTecnico = this.obtenerPorTecnico.bind(this);
        this.obtenerMotivos = this.obtenerMotivos.bind(this);
        this.obtenerProximoNumero = this.obtenerProximoNumero.bind(this);
        this.obtenerEstadisticas = this.obtenerEstadisticas.bind(this);
        this.crear = this.crear.bind(this);
        this.crearDesdeNS = this.crearDesdeNS.bind(this);
        this.actualizar = this.actualizar.bind(this);
        this.aprobar = this.aprobar.bind(this);
        this.rechazar = this.rechazar.bind(this);
        this.procesar = this.procesar.bind(this);
        this.aprobarYProcesar = this.aprobarYProcesar.bind(this);
        this.eliminar = this.eliminar.bind(this);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/devoluciones
     */
    async obtenerTodas(req, res) {
        try {
            const filtros = {
                estado: req.query.estado,
                orden_aplicacion_id: req.query.orden_id,
                nota_salida_id: req.query.ns_id,
                devuelto_por_id: req.query.tecnico_id
            };

            const devoluciones = await this.devService.obtenerTodas(filtros);

            res.json({
                success: true,
                data: devoluciones.map(d => d.toJSON()),
                total: devoluciones.length
            });

        } catch (error) {
            console.error('Error al obtener devoluciones:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener devoluciones'
            });
        }
    }

    /**
     * GET /api/devoluciones/:id
     */
    async obtenerPorId(req, res) {
        try {
            const devolucion = await this.devService.obtenerPorId(parseInt(req.params.id));

            if (!devolucion) {
                return res.status(404).json({
                    success: false,
                    error: 'Devolución no encontrada'
                });
            }

            res.json({
                success: true,
                data: devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al obtener devolución:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener devolución'
            });
        }
    }

    /**
     * GET /api/devoluciones/pendientes
     */
    async obtenerPendientes(req, res) {
        try {
            const devoluciones = await this.devService.obtenerPendientes();

            res.json({
                success: true,
                data: devoluciones.map(d => d.toJSON()),
                total: devoluciones.length
            });

        } catch (error) {
            console.error('Error al obtener pendientes:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener devoluciones pendientes'
            });
        }
    }

    /**
     * GET /api/devoluciones/mis-devoluciones
     */
    async obtenerPorTecnico(req, res) {
        try {
            const tecnicoId = req.usuario.id;
            const devoluciones = await this.devService.obtenerPorTecnico(tecnicoId);

            res.json({
                success: true,
                data: devoluciones.map(d => d.toJSON()),
                total: devoluciones.length
            });

        } catch (error) {
            console.error('Error al obtener devoluciones del técnico:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener devoluciones'
            });
        }
    }

    /**
     * GET /api/devoluciones/motivos
     */
    async obtenerMotivos(req, res) {
        try {
            const motivos = await this.devService.obtenerMotivos();

            res.json({
                success: true,
                data: motivos
            });

        } catch (error) {
            console.error('Error al obtener motivos:', error);
            res.status(500).json({
                success: false,
                error: 'Error al obtener motivos'
            });
        }
    }

    /**
     * GET /api/devoluciones/proximo-numero
     */
    async obtenerProximoNumero(req, res) {
        try {
            const resultado = await this.devService.obtenerProximoNumero();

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
     * GET /api/devoluciones/estadisticas
     */
    async obtenerEstadisticas(req, res) {
        try {
            const stats = await this.devService.obtenerEstadisticas();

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
     * POST /api/devoluciones
     */
    async crear(req, res) {
        try {
            const resultado = await this.devService.crear(req.body, req.usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error,
                    errores: resultado.errores
                });
            }

            res.status(201).json({
                success: true,
                message: 'Devolución creada exitosamente',
                data: resultado.devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al crear devolución:', error);
            res.status(500).json({
                success: false,
                error: 'Error al crear devolución'
            });
        }
    }

    /**
     * POST /api/devoluciones/desde-ns/:nsId
     */
    async crearDesdeNS(req, res) {
        try {
            const resultado = await this.devService.crearDesdeNS(
                parseInt(req.params.nsId),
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
                message: 'Devolución creada desde nota de salida',
                data: resultado.devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al crear devolución desde NS:', error);
            res.status(500).json({
                success: false,
                error: 'Error al crear devolución'
            });
        }
    }

    /**
     * PUT /api/devoluciones/:id
     */
    async actualizar(req, res) {
        try {
            const resultado = await this.devService.actualizar(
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
                message: 'Devolución actualizada',
                data: resultado.devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al actualizar devolución:', error);
            res.status(500).json({
                success: false,
                error: 'Error al actualizar devolución'
            });
        }
    }

    /**
     * POST /api/devoluciones/:id/aprobar
     */
    async aprobar(req, res) {
        try {
            const resultado = await this.devService.aprobar(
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
                message: 'Devolución aprobada',
                data: resultado.devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al aprobar devolución:', error);
            res.status(500).json({
                success: false,
                error: 'Error al aprobar devolución'
            });
        }
    }

    /**
     * POST /api/devoluciones/:id/rechazar
     */
    async rechazar(req, res) {
        try {
            const { motivo } = req.body;

            if (!motivo || motivo.trim().length < 10) {
                return res.status(400).json({
                    success: false,
                    error: 'Debe especificar el motivo del rechazo (mínimo 10 caracteres)'
                });
            }

            const resultado = await this.devService.rechazar(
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
                message: 'Devolución rechazada',
                data: resultado.devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al rechazar devolución:', error);
            res.status(500).json({
                success: false,
                error: 'Error al rechazar devolución'
            });
        }
    }

    /**
     * POST /api/devoluciones/:id/procesar
     */
    async procesar(req, res) {
        try {
            const resultado = await this.devService.procesar(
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
                message: 'Devolución procesada - productos reingresados al inventario',
                data: resultado.devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al procesar devolución:', error);
            res.status(500).json({
                success: false,
                error: 'Error al procesar devolución'
            });
        }
    }

    /**
     * POST /api/devoluciones/:id/aprobar-y-procesar
     */
    async aprobarYProcesar(req, res) {
        try {
            const resultado = await this.devService.aprobarYProcesar(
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
                message: 'Devolución aprobada y procesada',
                data: resultado.devolucion.toJSON()
            });

        } catch (error) {
            console.error('Error al aprobar y procesar:', error);
            res.status(500).json({
                success: false,
                error: 'Error al aprobar y procesar devolución'
            });
        }
    }

    /**
     * DELETE /api/devoluciones/:id
     */
    async eliminar(req, res) {
        try {
            const resultado = await this.devService.eliminar(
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
                message: 'Devolución eliminada'
            });

        } catch (error) {
            console.error('Error al eliminar devolución:', error);
            res.status(500).json({
                success: false,
                error: 'Error al eliminar devolución'
            });
        }
    }
}

module.exports = DevolucionController;

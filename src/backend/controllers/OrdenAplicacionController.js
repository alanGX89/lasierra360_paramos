/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: ORDEN DE APLICACIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones HTTP para Órdenes de Aplicación (OA).
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const db = require('../config/database');
const { PERMISOS, tienePermiso } = require('../config/roles');

class OrdenAplicacionController {
    /**
     * Constructor
     * @param {OrdenAplicacionService} ordenService - Servicio de órdenes
     */
    constructor(ordenService) {
        this.ordenService = ordenService;
    }

    async _log(nivel, accion, descripcion, req) {
        try {
            await db.query(
                `INSERT INTO sistema_logs (tipo, nivel, usuario_id, usuario_nombre, accion, modulo, descripcion, ip_address, created_at)
                 VALUES ('operacion', $1, $2, $3, $4, 'ordenes', $5, $6, NOW())`,
                [nivel, req.session?.userId, req.session?.username, accion, descripcion, req.ip]
            );
        } catch (e) { /* silencioso */ }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/ordenes
     * Lista todas las órdenes
     */
    async listar(req, res) {
        try {
            const filtros = {
                estado: req.query.estado,
                campania: req.query.campania,
                fechaDesde: req.query.fechaDesde,
                fechaHasta: req.query.fechaHasta
            };

            // Limpiar filtros vacíos
            Object.keys(filtros).forEach(key => {
                if (!filtros[key]) delete filtros[key];
            });

            // tecnico_agronomo solo ve sus propias OA
            const rolSesion = req.session?.rol || req.session?.user?.rol;
            if (['tecnico_agronomo', 'tecnico', 'encargado_agronomo', 'auxiliar_agronomo'].includes(rolSesion)) {
                filtros.tecnico_id = req.session.userId;
            }

            const ordenes = await this.ordenService.obtenerTodas(filtros);

            return res.json(ordenes.map(o => o.toJSON()));

        } catch (error) {
            console.error('Error al listar órdenes:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener órdenes'
            });
        }
    }

    /**
     * GET /api/ordenes/pendientes
     * Lista órdenes pendientes de aprobación
     */
    async listarPendientes(req, res) {
        try {
            const ordenes = await this.ordenService.obtenerPendientesAprobacion();

            return res.json({
                success: true,
                data: ordenes.map(o => o.toJSON()),
                total: ordenes.length
            });

        } catch (error) {
            console.error('Error al listar pendientes:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener órdenes pendientes'
            });
        }
    }

    /**
     * GET /api/ordenes/aprobadas
     * Lista órdenes aprobadas (listas para NS)
     */
    async listarAprobadas(req, res) {
        try {
            const ordenes = await this.ordenService.obtenerAprobadas();

            return res.json({
                success: true,
                data: ordenes.map(o => o.toJSON()),
                total: ordenes.length
            });

        } catch (error) {
            console.error('Error al listar aprobadas:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener órdenes aprobadas'
            });
        }
    }

    /**
     * GET /api/ordenes/proximo-numero
     * Obtiene el próximo número de orden
     */
    async proximoNumero(req, res) {
        try {
            const { campania, anio } = req.query;

            if (!campania || !anio) {
                return res.status(400).json({
                    success: false,
                    error: 'Campaña y año son requeridos'
                });
            }

            const resultado = await this.ordenService.obtenerProximoNumero(campania, parseInt(anio));

            return res.json({
                success: true,
                ...resultado
            });

        } catch (error) {
            console.error('Error al obtener próximo número:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener próximo número'
            });
        }
    }

    /**
     * GET /api/ordenes/estadisticas
     * Obtiene estadísticas de órdenes
     */
    async estadisticas(req, res) {
        try {
            const stats = await this.ordenService.obtenerEstadisticas();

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
     * GET /api/ordenes/flujo
     * Obtiene el flujo completo de OA -> NS -> DEV -> DA
     */
    async flujoCompleto(req, res) {
        try {
            const filtros = this._filtrosFlujo(req);
            const flujo = await this.ordenService.obtenerFlujoCompleto(filtros);

            return res.json({
                success: true,
                data: flujo,
                total: flujo.length
            });

        } catch (error) {
            console.error('Error al obtener flujo completo:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener flujo de seguimiento'
            });
        }
    }

    /**
     * Filtros de /flujo y /flujo/reporte.pdf: los de la pantalla, más el recorte
     * por rol (sin OA_VER_TODAS, cada quien ve solo lo suyo — ver flujoCompleto).
     */
    _filtrosFlujo(req) {
        const filtros = {
            estado: req.query.estado,
            fechaDesde: req.query.fechaDesde,
            fechaHasta: req.query.fechaHasta,
            campania: req.query.campania
        };

        const rol = req.session.rol;
        if (!tienePermiso(rol, PERMISOS.OA_VER_TODAS)) {
            if (rol === 'auxiliar_agronomo') {
                filtros.auxiliarId = req.usuario.id;
                if (req.query.verTodo !== '1') filtros.soloConDescargoPendiente = true;
            } else {
                filtros.misOrdenesUsuarioId = req.usuario.id;
            }
        }

        Object.keys(filtros).forEach(key => {
            if (!filtros[key]) delete filtros[key];
        });
        return filtros;
    }

    /**
     * GET /api/ordenes/flujo/reporte.pdf
     * Informe en PDF del mismo flujo (OA → NS → DEV → DA), con los mismos
     * filtros y el mismo recorte por rol que la pantalla.
     */
    async flujoReportePdf(req, res) {
        try {
            const filtros = this._filtrosFlujo(req);
            const flujo = await this.ordenService.obtenerFlujoCompleto(filtros);
            const SeguimientoFlujoPdfService = require('../services/SeguimientoFlujoPdfService');
            const { buffer, nombre } = await SeguimientoFlujoPdfService.generar(flujo, filtros, req.usuario.nombre_completo);

            res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}"`, 'Content-Length': buffer.length });
            res.send(buffer);
        } catch (error) {
            console.error('Error al generar el informe de aplicaciones:', error.message);
            return res.status(500).json({
                success: false,
                error: 'No se pudo generar el informe'
            });
        }
    }

    /**
     * GET /api/ordenes/:id
     * Obtiene una orden por ID
     */
    async obtenerPorId(req, res) {
        try {
            const { id } = req.params;
            const orden = await this.ordenService.obtenerPorId(parseInt(id));

            if (!orden) {
                return res.status(404).json({
                    success: false,
                    error: 'Orden no encontrada'
                });
            }

            return res.json(orden.toJSON());

        } catch (error) {
            console.error('Error al obtener orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener orden'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CREACIÓN/ACTUALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/ordenes
     * Crea una nueva orden
     */
    async crear(req, res) {
        try {
            const usuario = {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto
            };

            const resultado = await this.ordenService.crear(req.body, usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            console.log(`✓ Orden ${resultado.orden.numero_orden} creada por ${usuario.username}`);
            this._log('info', 'CREAR_OA', `Orden ${resultado.orden.numero_orden} creada`, req);

            return res.status(201).json({
                success: true,
                message: 'Orden creada exitosamente',
                id: resultado.orden.id,
                data: resultado.orden.toJSON()
            });

        } catch (error) {
            console.error('Error al crear orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al crear orden'
            });
        }
    }

    /**
     * PUT /api/ordenes/:id
     * Actualiza una orden
     */
    async actualizar(req, res) {
        try {
            const { id } = req.params;
            const usuario = {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto
            };

            const resultado = await this.ordenService.actualizar(parseInt(id), req.body, usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            return res.json({
                success: true,
                message: 'Orden actualizada exitosamente',
                data: resultado.orden.toJSON()
            });

        } catch (error) {
            console.error('Error al actualizar orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al actualizar orden'
            });
        }
    }

    /**
     * DELETE /api/ordenes/:id
     * Elimina una orden (solo borradores)
     */
    async eliminar(req, res) {
        try {
            const { id } = req.params;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.ordenService.eliminar(parseInt(id), usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            return res.json({
                success: true,
                message: 'Orden eliminada'
            });

        } catch (error) {
            console.error('Error al eliminar orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al eliminar orden'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE FLUJO DE TRABAJO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/ordenes/:id/enviar
     * Envía una orden para aprobación
     */
    async enviarParaAprobacion(req, res) {
        try {
            const { id } = req.params;
            const usuario = {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto
            };

            const resultado = await this.ordenService.enviarParaAprobacion(parseInt(id), usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error,
                    errores: resultado.errores
                });
            }

            console.log(`✓ Orden ${resultado.orden.numero_orden} emitida (aprobada)`);

            return res.json({
                success: true,
                message: 'Orden emitida',
                data: resultado.orden.toJSON()
            });

        } catch (error) {
            console.error('Error al enviar orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al enviar orden'
            });
        }
    }

    /**
     * POST /api/ordenes/:id/aprobar
     * Aprueba una orden
     */
    async aprobar(req, res) {
        try {
            const { id } = req.params;
            const usuario = {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto
            };

            const resultado = await this.ordenService.aprobar(parseInt(id), usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`✓ Orden ${resultado.orden.numero_orden} aprobada por ${usuario.username}`);
            this._log('info', 'APROBAR_OA', `Orden ${resultado.orden.numero_orden} aprobada por ${usuario.username}`, req);

            return res.json({
                success: true,
                message: 'Orden aprobada exitosamente',
                data: resultado.orden.toJSON()
            });

        } catch (error) {
            console.error('Error al aprobar orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al aprobar orden'
            });
        }
    }

    /**
     * POST /api/ordenes/:id/rechazar
     * Rechaza una orden
     */
    async rechazar(req, res) {
        try {
            const { id } = req.params;
            const { motivo } = req.body;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.ordenService.rechazar(parseInt(id), motivo, usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`✓ Orden ${resultado.orden.numero_orden} rechazada por ${usuario.username}`);
            this._log('warning', 'RECHAZAR_OA', `Orden ${resultado.orden.numero_orden} rechazada por ${usuario.username}`, req);

            return res.json({
                success: true,
                message: 'Orden rechazada',
                data: resultado.orden.toJSON()
            });

        } catch (error) {
            console.error('Error al rechazar orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al rechazar orden'
            });
        }
    }

    /**
     * POST /api/ordenes/:id/ejecutar
     * Marca una orden como ejecutada
     */
    async marcarEjecutada(req, res) {
        try {
            const { id } = req.params;
            const datosEjecucion = req.body;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.ordenService.marcarEjecutada(
                parseInt(id),
                datosEjecucion,
                usuario
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`✓ Orden ${resultado.orden.numero_orden} marcada como ejecutada`);

            return res.json({
                success: true,
                message: 'Orden marcada como ejecutada',
                data: resultado.orden.toJSON()
            });

        } catch (error) {
            console.error('Error al marcar ejecutada:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al marcar orden como ejecutada'
            });
        }
    }

    /**
     * POST /api/ordenes/:id/cancelar
     * Cancela una orden
     */
    async cancelar(req, res) {
        try {
            const { id } = req.params;
            const usuario = {
                id: req.session.userId,
                username: req.session.username
            };

            const resultado = await this.ordenService.cancelar(parseInt(id), usuario);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`✓ Orden cancelada por ${usuario.username}`);

            return res.json({
                success: true,
                message: 'Orden cancelada'
            });

        } catch (error) {
            console.error('Error al cancelar orden:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al cancelar orden'
            });
        }
    }
}

module.exports = OrdenAplicacionController;

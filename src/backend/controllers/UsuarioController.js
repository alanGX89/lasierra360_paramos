/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: USUARIO - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones HTTP relacionadas con gestión de usuarios:
 * - CRUD de usuarios
 * - Consultas y filtros
 * - Estadísticas
 *
 * Acceso: Solo Gerente puede gestionar usuarios
 *
 * @version 2.0.0 - PostgreSQL (async/await)
 * @date 2026-01-29
 */

const { ROLES } = require('../config/roles');

class UsuarioController {
    /**
     * Constructor del controlador
     * @param {UsuarioService} usuarioService - Servicio de usuarios
     */
    constructor(usuarioService) {
        this.usuarioService = usuarioService;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/usuarios
     * Lista todos los usuarios
     */
    async listar(req, res) {
        try {
            const incluirInactivos = req.query.incluirInactivos === 'true';
            const usuarios = await this.usuarioService.obtenerTodos(incluirInactivos);

            return res.json({
                success: true,
                data: usuarios.map(u => u.toJSON()),
                total: usuarios.length
            });
        } catch (error) {
            console.error('Error al listar usuarios:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener usuarios'
            });
        }
    }

    /**
     * GET /api/usuarios/:id
     * Obtiene un usuario por ID
     */
    async obtenerPorId(req, res) {
        try {
            const { id } = req.params;
            const usuario = await this.usuarioService.obtenerPorId(parseInt(id));

            if (!usuario) {
                return res.status(404).json({
                    success: false,
                    error: 'Usuario no encontrado'
                });
            }

            return res.json({
                success: true,
                data: usuario.toJSON()
            });
        } catch (error) {
            console.error('Error al obtener usuario:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener usuario'
            });
        }
    }

    /**
     * GET /api/usuarios/rol/:rol
     * Obtiene usuarios por rol
     */
    async obtenerPorRol(req, res) {
        try {
            const { rol } = req.params;

            if (!Object.values(ROLES).includes(rol)) {
                return res.status(400).json({
                    success: false,
                    error: `Rol inválido. Roles válidos: ${Object.values(ROLES).join(', ')}`
                });
            }

            const usuarios = await this.usuarioService.obtenerPorRol(rol);

            return res.json({
                success: true,
                data: usuarios.map(u => u.toJSON()),
                total: usuarios.length
            });
        } catch (error) {
            console.error('Error al obtener usuarios por rol:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener usuarios'
            });
        }
    }

    /**
     * GET /api/usuarios/estadisticas
     * Obtiene estadísticas de usuarios
     */
    async estadisticas(req, res) {
        try {
            const stats = await this.usuarioService.obtenerEstadisticas();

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

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE MODIFICACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/usuarios
     * Crea un nuevo usuario
     */
    async crear(req, res) {
        try {
            const resultado = await this.usuarioService.crear(req.body);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            console.log(`✓ Usuario creado por ${req.session.username}: ${resultado.usuario.username}`);

            return res.status(201).json({
                success: true,
                message: 'Usuario creado exitosamente',
                data: resultado.usuario.toJSON()
            });
        } catch (error) {
            console.error('Error al crear usuario:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al crear usuario'
            });
        }
    }

    /**
     * PUT /api/usuarios/:id
     * Actualiza un usuario existente
     */
    async actualizar(req, res) {
        try {
            const { id } = req.params;
            const resultado = await this.usuarioService.actualizar(parseInt(id), req.body);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            console.log(`✓ Usuario actualizado por ${req.session.username}: ${resultado.usuario.username}`);

            return res.json({
                success: true,
                message: 'Usuario actualizado exitosamente',
                data: resultado.usuario.toJSON()
            });
        } catch (error) {
            console.error('Error al actualizar usuario:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al actualizar usuario'
            });
        }
    }

    /**
     * DELETE /api/usuarios/:id
     * Desactiva un usuario (soft delete)
     */
    async desactivar(req, res) {
        try {
            const { id } = req.params;
            const userId = parseInt(id);

            // No permitir auto-desactivación
            if (userId === req.session.userId) {
                return res.status(400).json({
                    success: false,
                    error: 'No puede desactivar su propia cuenta'
                });
            }

            const resultado = await this.usuarioService.desactivar(userId);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`✓ Usuario desactivado por ${req.session.username}: ID ${id}`);

            return res.json({
                success: true,
                message: 'Usuario desactivado exitosamente'
            });
        } catch (error) {
            console.error('Error al desactivar usuario:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al desactivar usuario'
            });
        }
    }

    /**
     * POST /api/usuarios/:id/reactivar
     * Reactiva un usuario desactivado
     */
    async reactivar(req, res) {
        try {
            const { id } = req.params;
            const resultado = await this.usuarioService.reactivar(parseInt(id));

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`✓ Usuario reactivado por ${req.session.username}: ID ${id}`);

            return res.json({
                success: true,
                message: 'Usuario reactivado exitosamente'
            });
        } catch (error) {
            console.error('Error al reactivar usuario:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al reactivar usuario'
            });
        }
    }

    /**
     * DELETE /api/usuarios/:id/eliminar
     * Elimina permanentemente un usuario
     */
    async eliminarPermanente(req, res) {
        try {
            const { id } = req.params;
            const userId = parseInt(id);

            if (userId === req.session.userId) {
                return res.status(400).json({
                    success: false,
                    error: 'No puede eliminar su propia cuenta'
                });
            }

            const resultado = await this.usuarioService.eliminarPermanente(userId);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`🗑️  Usuario eliminado permanentemente por ${req.session.username}: ID ${id}`);

            return res.json({
                success: true,
                message: 'Usuario eliminado permanentemente del sistema'
            });
        } catch (error) {
            console.error('Error al eliminar usuario:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al eliminar usuario'
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS AUXILIARES
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/usuarios/roles
     * Lista los roles disponibles
     */
    async listarRoles(req, res) {
        try {
            const roles = Object.entries(ROLES).map(([key, value]) => ({
                id: value,
                nombre: key,
                descripcion: this._getDescripcionRol(value)
            }));

            return res.json({
                success: true,
                data: roles
            });
        } catch (error) {
            console.error('Error al listar roles:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener roles'
            });
        }
    }

    /**
     * Obtiene descripción de un rol
     * @private
     */
    _getDescripcionRol(rol) {
        const descripciones = {
            [ROLES.SYSADMIN]:          'Administrador del Sistema — Gestiona usuarios y configuración',
            [ROLES.GERENTE]:           'Gerente General — Aprueba órdenes y gestiona inventario',
            [ROLES.TECNICO_AGRONOMO]:  'Técnico Agrónomo — Crea órdenes y ejecuta aplicaciones en campo',
            [ROLES.ADMINISTRADOR]:     'Administrador — Despacha productos y gestiona devoluciones',
            [ROLES.CONTADOR]:          'Contador — Gestión de precios y valorizaciones de inventario',
            [ROLES.AUXILIAR_AGRONOMO]: 'Auxiliar Agrónomo — Ejecuta tareas fitosanitarias de campo'
        };
        return descripciones[rol] || 'Sin descripción';
    }
}

module.exports = UsuarioController;

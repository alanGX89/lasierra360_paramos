/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: AUTENTICACIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja las peticiones HTTP relacionadas con autenticación:
 * - Login
 * - Logout
 * - Información de sesión
 * - Cambio de contraseña
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const db = require('../config/database');

class AuthController {
    /**
     * Constructor del controlador
     * @param {UsuarioService} usuarioService - Servicio de usuarios
     */
    constructor(usuarioService) {
        this.usuarioService = usuarioService;
    }

    /**
     * Registra un evento en sistema_logs
     */
    async _registrarLog(nivel, accion, modulo, descripcion, userId, username, ip) {
        try {
            await db.query(
                `INSERT INTO sistema_logs (tipo, nivel, usuario_id, usuario_nombre, accion, modulo, descripcion, ip_address, created_at)
                 VALUES ('auth', $1, $2, $3, $4, $5, $6, $7, NOW())`,
                [nivel, userId, username, accion, modulo, descripcion, ip]
            );
        } catch (e) {
            console.error('Error registrando log:', e.message);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ENDPOINTS DE AUTENTICACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/auth/login
     * Inicia sesión de usuario
     */
    async login(req, res) {
        try {
            const { username, password } = req.body;

            // Validar entrada
            if (!username || !password) {
                return res.status(400).json({
                    success: false,
                    error: 'Usuario y contraseña son requeridos'
                });
            }

            // Autenticar
            const resultado = await this.usuarioService.autenticar(username, password);

            if (!resultado.success) {
                // Registrar intento fallido
                this._registrarLog('warning', 'LOGIN_FALLIDO', 'auth',
                    `Intento fallido para: ${username}`,
                    null, username, req.ip);

                return res.status(401).json({
                    success: false,
                    error: resultado.error
                });
            }

            // Crear sesión
            const usuario = resultado.usuario;
            req.session.userId = usuario.id;
            req.session.username = usuario.username;
            req.session.nombreCompleto = usuario.nombre_completo;
            req.session.rol = usuario.rol;
            req.session.permisos = usuario.permisos;

            console.log(`✓ Login exitoso: ${usuario.username} (${usuario.rol})`);

            // Registrar en logs del sistema
            this._registrarLog('info', 'LOGIN', 'auth',
                `Inicio de sesion: ${usuario.username} (${usuario.rol})`,
                usuario.id, usuario.username, req.ip);

            return res.json({
                success: true,
                message: 'Inicio de sesión exitoso',
                usuario: usuario.toJSON()
            });
        } catch (error) {
            console.error('Error en login:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    }

    /**
     * POST /api/auth/logout
     * Cierra la sesión del usuario
     */
    async logout(req, res) {
        try {
            const username = req.session.username || 'Desconocido';
            const userId = req.session.userId;

            // Registrar antes de destruir la sesion
            this._registrarLog('info', 'LOGOUT', 'auth',
                `Cierre de sesion: ${username}`,
                userId, username, req.ip);

            req.session.destroy((err) => {
                if (err) {
                    console.error('Error al cerrar sesión:', err);
                    return res.status(500).json({
                        success: false,
                        error: 'Error al cerrar sesión'
                    });
                }

                console.log(`✓ Logout: ${username}`);

                return res.json({
                    success: true,
                    message: 'Sesión cerrada exitosamente'
                });
            });
        } catch (error) {
            console.error('Error en logout:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    }

    /**
     * GET /api/auth/me
     * Obtiene información del usuario actual
     */
    async me(req, res) {
        try {
            if (!req.session || !req.session.userId) {
                return res.status(401).json({
                    success: false,
                    error: 'No hay sesión activa'
                });
            }

            const usuario = await this.usuarioService.obtenerPorId(req.session.userId);

            if (!usuario) {
                return res.status(404).json({
                    success: false,
                    error: 'Usuario no encontrado'
                });
            }

            return res.json({
                success: true,
                usuario: usuario.toJSON()
            });
        } catch (error) {
            console.error('Error en me:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    }

    /**
     * POST /api/auth/cambiar-password
     * Cambia la contraseña del usuario actual
     */
    async cambiarPassword(req, res) {
        try {
            const { passwordActual, passwordNuevo } = req.body;
            const userId = req.session.userId;

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    error: 'No autorizado'
                });
            }

            if (!passwordActual || !passwordNuevo) {
                return res.status(400).json({
                    success: false,
                    error: 'Contraseña actual y nueva son requeridas'
                });
            }

            const resultado = await this.usuarioService.cambiarPassword(
                userId,
                passwordActual,
                passwordNuevo
            );

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    error: resultado.error
                });
            }

            console.log(`✓ Contraseña cambiada: ${req.session.username}`);

            return res.json({
                success: true,
                message: 'Contraseña actualizada exitosamente'
            });
        } catch (error) {
            console.error('Error al cambiar contraseña:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    }

    /**
     * GET /api/auth/check
     * Verifica si hay una sesión activa
     */
    async check(req, res) {
        const isAuthenticated = !!(req.session && req.session.userId);

        return res.json({
            success: true,
            authenticated: isAuthenticated,
            usuario: isAuthenticated ? {
                id: req.session.userId,
                username: req.session.username,
                nombre_completo: req.session.nombreCompleto,
                rol: req.session.rol
            } : null
        });
    }
}

module.exports = AuthController;

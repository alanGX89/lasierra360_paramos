/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: USUARIO - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Define las rutas de gestión de usuarios:
 * - GET    /api/usuarios              - Listar usuarios
 * - GET    /api/usuarios/roles        - Listar roles disponibles
 * - GET    /api/usuarios/estadisticas - Estadísticas de usuarios
 * - GET    /api/usuarios/rol/:rol     - Usuarios por rol
 * - GET    /api/usuarios/:id          - Obtener usuario por ID
 * - POST   /api/usuarios              - Crear usuario (solo Gerente)
 * - PUT    /api/usuarios/:id          - Actualizar usuario (solo Gerente)
 * - DELETE /api/usuarios/:id          - Desactivar usuario (solo Gerente)
 * - POST   /api/usuarios/:id/reactivar - Reactivar usuario (solo Gerente)
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const express = require('express');
const {
    requireAuth,
    requireGerente,
    requirePermiso,
    PERMISOS
} = require('../middlewares/auth');

/**
 * Crea el router de usuarios
 * @param {UsuarioController} usuarioController - Controlador de usuarios
 * @returns {express.Router}
 */
function createUsuarioRoutes(usuarioController) {
    const router = express.Router();

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CONSULTA (requieren autenticación básica)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * GET /api/usuarios/roles
     * Lista los roles disponibles del sistema
     */
    router.get('/roles', requireAuth, (req, res) => usuarioController.listarRoles(req, res));

    /**
     * GET /api/usuarios/estadisticas
     * Obtiene estadísticas de usuarios (solo Gerente)
     */
    router.get(
        '/estadisticas',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_VER),
        (req, res) => usuarioController.estadisticas(req, res)
    );

    /**
     * GET /api/usuarios/rol/:rol
     * Obtiene usuarios filtrados por rol
     */
    router.get(
        '/rol/:rol',
        requireAuth,
        (req, res) => usuarioController.obtenerPorRol(req, res)
    );

    /**
     * GET /api/usuarios
     * Lista todos los usuarios (solo Gerente)
     */
    router.get(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_VER),
        (req, res) => usuarioController.listar(req, res)
    );

    /**
     * GET /api/usuarios/:id
     * Obtiene un usuario por ID (solo Gerente)
     */
    router.get(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_VER),
        (req, res) => usuarioController.obtenerPorId(req, res)
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE MODIFICACIÓN (solo Gerente)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/usuarios
     * Crea un nuevo usuario
     * Body: { username, password, nombre_completo, email, rol }
     */
    router.post(
        '/',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_CREAR),
        (req, res) => usuarioController.crear(req, res)
    );

    /**
     * PUT /api/usuarios/:id
     * Actualiza un usuario existente
     * Body: { username?, nombre_completo?, email?, rol?, activo? }
     */
    router.put(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_EDITAR),
        (req, res) => usuarioController.actualizar(req, res)
    );

    /**
     * DELETE /api/usuarios/:id
     * Desactiva un usuario (soft delete)
     */
    router.delete(
        '/:id',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_EDITAR),
        (req, res) => usuarioController.desactivar(req, res)
    );

    /**
     * POST /api/usuarios/:id/reactivar
     * Reactiva un usuario desactivado
     */
    router.post(
        '/:id/reactivar',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_EDITAR),
        (req, res) => usuarioController.reactivar(req, res)
    );

    /**
     * DELETE /api/usuarios/:id/eliminar
     * Elimina un usuario permanentemente (hard delete)
     */
    router.delete(
        '/:id/eliminar',
        requireAuth,
        requirePermiso(PERMISOS.USUARIOS_EDITAR),
        (req, res) => usuarioController.eliminarPermanente(req, res)
    );

    return router;
}

module.exports = createUsuarioRoutes;

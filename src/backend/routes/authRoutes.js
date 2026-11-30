/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: AUTENTICACIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Define las rutas de autenticación del sistema:
 * - POST /api/auth/login      - Iniciar sesión
 * - POST /api/auth/logout     - Cerrar sesión
 * - GET  /api/auth/me         - Información del usuario actual
 * - GET  /api/auth/check      - Verificar sesión activa
 * - POST /api/auth/cambiar-password - Cambiar contraseña
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const express = require('express');
const { requireAuth } = require('../middlewares/auth');

/**
 * Crea el router de autenticación
 * @param {AuthController} authController - Controlador de autenticación
 * @returns {express.Router}
 */
function createAuthRoutes(authController) {
    const router = express.Router();

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS PÚBLICAS (no requieren autenticación)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/auth/login
     * Inicia sesión de usuario
     * Body: { username: string, password: string }
     */
    router.post('/login', (req, res) => authController.login(req, res));

    /**
     * GET /api/auth/check
     * Verifica si hay sesión activa
     * Response: { authenticated: boolean, usuario: Object|null }
     */
    router.get('/check', (req, res) => authController.check(req, res));

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS PROTEGIDAS (requieren autenticación)
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * POST /api/auth/logout
     * Cierra la sesión del usuario
     */
    router.post('/logout', requireAuth, (req, res) => authController.logout(req, res));

    /**
     * GET /api/auth/me
     * Obtiene información del usuario actual
     * Response: { usuario: Object }
     */
    router.get('/me', requireAuth, (req, res) => authController.me(req, res));

    /**
     * POST /api/auth/cambiar-password
     * Cambia la contraseña del usuario actual
     * Body: { passwordActual: string, passwordNuevo: string }
     */
    router.post('/cambiar-password', requireAuth, (req, res) => authController.cambiarPassword(req, res));

    return router;
}

module.exports = createAuthRoutes;

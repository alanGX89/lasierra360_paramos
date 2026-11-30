/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ÍNDICE DE CONTROLADORES - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Exporta todos los controladores del sistema.
 *
 * @version 2.0.0
 * @date 2026-01-28
 */

const AuthController = require('./AuthController');
const UsuarioController = require('./UsuarioController');
const OrdenAplicacionController = require('./OrdenAplicacionController');
const ProductoController = require('./ProductoController');

module.exports = {
    AuthController,
    UsuarioController,
    OrdenAplicacionController,
    ProductoController
};

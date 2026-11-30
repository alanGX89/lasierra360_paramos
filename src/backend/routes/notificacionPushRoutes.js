/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS DE NOTIFICACIONES PUSH
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const express = require('express');
const { requireAuth } = require('../middlewares/auth');

function createNotificacionPushRoutes(controller) {
    const router = express.Router();

    // Rutas de notificaciones push (requieren sesion)
    router.get('/public-key', requireAuth, (req, res) => controller.obtenerClavePublica(req, res));
    router.post('/suscribir', requireAuth, (req, res) => controller.suscribir(req, res));
    router.post('/enviar-prueba', requireAuth, (req, res) => controller.enviarPrueba(req, res));

    // Rutas de historial de notificaciones
    router.get('/', requireAuth, (req, res) => controller.obtenerMisNotificaciones(req, res));
    router.post('/marcar-leidas', requireAuth, (req, res) => controller.marcarLeidas(req, res));
    router.post('/:id/leida', requireAuth, (req, res) => controller.marcarUnaLeida(req, res));

    return router;
}


module.exports = createNotificacionPushRoutes;

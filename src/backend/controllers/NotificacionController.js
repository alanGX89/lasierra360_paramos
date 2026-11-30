/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: NOTIFICACIONES
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const NotificacionRepository = require('../repositories/NotificacionRepository');

class NotificacionController {
    /**
     * GET /api/notificaciones
     * Obtiene las notificaciones del usuario actual
     */
    async obtenerMisNotificaciones(req, res) {
        try {
            const usuarioId = req.session.userId;
            const rol = req.session.userRol; // Asumiendo que el middleware de sesion lo pone ahi
            
            // Si no esta en session.userRol, intentar con req.session.user.rol
            const userRol = rol || (req.session.user ? req.session.user.rol : null);

            const notificaciones = await NotificacionRepository.obtenerParaUsuario(usuarioId, userRol);
            const noLeidas = await NotificacionRepository.contarNoLeidas(usuarioId, userRol);

            return res.json({
                success: true,
                data: notificaciones,
                noLeidas: noLeidas
            });
        } catch (error) {
            console.error('Error al obtener notificaciones:', error);
            return res.status(500).json({ success: false, error: 'Error al obtener notificaciones' });
        }
    }

    /**
     * POST /api/notificaciones/marcar-leidas
     * Marca todas las notificaciones como leidas
     */
    async marcarLeidas(req, res) {
        try {
            const usuarioId = req.session.userId;
            const rol = req.session.userRol || (req.session.user ? req.session.user.rol : null);

            await NotificacionRepository.marcarComoLeidas(usuarioId, rol);

            return res.json({ success: true });
        } catch (error) {
            console.error('Error al marcar notificaciones:', error);
            return res.status(500).json({ success: false, error: 'Error al marcar notificaciones' });
        }
    }

    /**
     * POST /api/notificaciones/:id/leida
     * Marca una notificacion como leida
     */
    async marcarUnaLeida(req, res) {
        try {
            const { id } = req.params;
            await NotificacionRepository.marcarUnaLeida(parseInt(id));
            return res.json({ success: true });
        } catch (error) {
            console.error('Error al marcar notificacion:', error);
            return res.status(500).json({ success: false, error: 'Error al marcar notificacion' });
        }
    }
}

module.exports = new NotificacionController();

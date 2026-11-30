/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR DE NOTIFICACIONES PUSH
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 */

class NotificacionPushController {
    constructor(notificacionPushService) {
        this.service = notificacionPushService;
    }

    /**
     * Endpoint: POST /api/notificaciones/suscribir
     */
    async suscribir(req, res) {
        try {
            const usuarioId = req.session.usuario_id;
            const suscripcionJson = req.body;

            if (!usuarioId) {
                return res.status(401).json({ success: false, error: 'Usuario no autenticado' });
            }

            if (!suscripcionJson || !suscripcionJson.endpoint) {
                return res.status(400).json({ success: false, error: 'Datos de suscripcion invalidos' });
            }

            const dispositivoInfo = req.headers['user-agent'] || 'Dispositivo desconocido';
            const resultado = await this.service.suscribirUsuario(usuarioId, suscripcionJson, dispositivoInfo);

            res.status(201).json({
                success: true,
                message: 'Suscripcion guardada exitosamente',
                data: { id: resultado.id }
            });

        } catch (error) {
            console.error('Error en NotificacionPushController.suscribir:', error);
            res.status(500).json({ success: false, error: 'Error interno al guardar la suscripcion' });
        }
    }

    /**
     * Endpoint: POST /api/notificaciones/enviar-prueba
     */
    async enviarPrueba(req, res) {
        try {
            const usuarioId = req.session.usuario_id;

            if (!usuarioId) {
                return res.status(401).json({ success: false, error: 'Usuario no autenticado' });
            }

            await this.service.enviarAUsuario(usuarioId, {
                title: 'Notificacion de Prueba',
                body: 'Esta es una notificacion push de prueba desde LaSierra360.',
                url: '/erp/dashboard'
            });

            res.json({ success: true, message: 'Notificacion enviada si existen dispositivos suscritos' });

        } catch (error) {
            console.error('Error en NotificacionPushController.enviarPrueba:', error);
            res.status(500).json({ success: false, error: 'Error al enviar notificacion' });
        }
    }

    /**
     * Endpoint: GET /api/notificaciones/public-key
     */
    obtenerClavePublica(req, res) {
        const publicKey = process.env.VAPID_PUBLIC_KEY;
        if (!publicKey) {
            return res.status(500).json({ success: false, error: 'Llave publica no configurada en el servidor' });
        }
        res.json({ success: true, data: { publicKey } });
    }

    /**
     * Endpoint: GET /api/notificaciones
     * Obtiene el historial de notificaciones del usuario
     */
    async obtenerMisNotificaciones(req, res) {
        try {
            const usuarioId = req.session.userId || req.session.usuario_id;
            const rol = req.session.rol || req.session.userRol;

            if (!usuarioId) {
                return res.status(401).json({ success: false, error: 'Usuario no autenticado' });
            }

            const notificaciones = await this.service.notifDb.obtenerParaUsuario(usuarioId, rol);
            const noLeidas = await this.service.notifDb.contarNoLeidas(usuarioId, rol);

            res.json({
                success: true,
                data: notificaciones,
                noLeidas: noLeidas
            });
        } catch (error) {
            console.error('Error en obtenerMisNotificaciones:', error);
            res.status(500).json({ success: false, error: 'Error al obtener historial de notificaciones' });
        }
    }

    /**
     * Endpoint: POST /api/notificaciones/marcar-leidas
     */
    async marcarLeidas(req, res) {
        try {
            const usuarioId = req.session.userId || req.session.usuario_id;
            const rol = req.session.rol || req.session.userRol;

            if (!usuarioId) {
                return res.status(401).json({ success: false, error: 'Usuario no autenticado' });
            }

            await this.service.notifDb.marcarComoLeidas(usuarioId, rol);
            res.json({ success: true });
        } catch (error) {
            console.error('Error en marcarLeidas:', error);
            res.status(500).json({ success: false, error: 'Error al marcar notificaciones' });
        }
    }

    /**
     * Endpoint: POST /api/notificaciones/:id/leida
     */
    async marcarUnaLeida(req, res) {
        try {
            const { id } = req.params;
            await this.service.notifDb.marcarUnaLeida(parseInt(id));
            res.json({ success: true });
        } catch (error) {
            console.error('Error en marcarUnaLeida:', error);
            res.status(500).json({ success: false, error: 'Error al marcar notificacion' });
        }
    }
}

module.exports = NotificacionPushController;


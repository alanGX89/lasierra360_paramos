/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: NOTIFICACIONES PUSH
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const webpush = require('web-push');
const NotificacionPushRepository = require('../repositories/NotificacionPushRepository');
const NotificacionRepository = require('../repositories/NotificacionRepository');

class NotificacionPushService {
    constructor() {
        this.repository = NotificacionPushRepository;
        this.notifDb = NotificacionRepository;
        this.isConfigured = false;
        this.configurarWebPush();
    }

    configurarWebPush() {
        // Configuracion inicial de VAPID keys
        const publicKey = process.env.VAPID_PUBLIC_KEY;
        const privateKey = process.env.VAPID_PRIVATE_KEY;

        if (publicKey && privateKey) {
            webpush.setVapidDetails(
                'mailto:admin@lasierra360.com',
                publicKey,
                privateKey
            );
            this.isConfigured = true;
            console.log('✓ Web Push Notifications configurado correctamente');
        } else {
            console.warn('⚠ Advertencia: VAPID_PUBLIC_KEY o VAPID_PRIVATE_KEY no configurados en variables de entorno.');
        }
    }

    /**
     * Guarda una nueva suscripcion en la base de datos
     * @param {number} usuarioId 
     * @param {Object} suscripcionJson 
     * @param {string} dispositivoInfo 
     */
    async suscribirUsuario(usuarioId, suscripcionJson, dispositivoInfo = '') {
        try {
            // Se asume validacion previa basica en el controller
            return await this.repository.guardarSuscripcion(usuarioId, suscripcionJson, dispositivoInfo);
        } catch (error) {
            console.error('Error suscribiendo usuario:', error);
            throw new Error('No se pudo guardar la suscripcion push');
        }
    }

    /**
     * Envia una notificacion a un usuario especifico y la guarda en DB
     * @param {number} usuarioId 
     * @param {Object} payloadData { title, body, url, type, data }
     */
    async enviarAUsuario(usuarioId, payloadData) {
        try {
            // 1. Guardar en DB para historial
            await this.notifDb.guardar({
                usuario_id: usuarioId,
                titulo: payloadData.title || payloadData.titulo,
                mensaje: payloadData.body || payloadData.mensaje,
                tipo: payloadData.type || 'info',
                data: payloadData.data || null
            });

            if (!this.isConfigured) return;

            // 2. Enviar via Web Push
            const suscripciones = await this.repository.obtenerSuscripcionesPorUsuario(usuarioId);
            if (suscripciones.length === 0) return;

            const payload = JSON.stringify(payloadData);

            // Enviar a todos los dispositivos del usuario
            for (const sub of suscripciones) {
                try {
                    await webpush.sendNotification(sub.suscripcion_json, payload);
                } catch (err) {
                    if (err.statusCode === 410) {
                        // Suscripcion ha expirado o ya no es valida, eliminar de DB
                        await this.repository.eliminarSuscripcion(sub.id);
                        console.log(`Suscripcion obsoleta eliminada (ID: ${sub.id})`);
                    } else {
                        console.error('Error enviando push a un dispositivo:', err);
                    }
                }
            }
        } catch (error) {
            console.error('Error en enviarAUsuario:', error);
        }
    }

    /**
     * Envia una notificacion a todos los usuarios que tengan un rol (ej. 'gerente') y la guarda en DB
     * @param {string} rol 
     * @param {Object} payloadData 
     */
    async enviarARol(rol, payloadData) {
        try {
            // 1. Guardar en DB para historial (una sola vez para el rol)
            await this.notifDb.guardar({
                rol: rol,
                titulo: payloadData.title || payloadData.titulo,
                mensaje: payloadData.body || payloadData.mensaje,
                tipo: payloadData.type || 'info',
                data: payloadData.data || null
            });

            if (!this.isConfigured) return;

            // 2. Enviar via Web Push
            const suscripciones = await this.repository.obtenerSuscripcionesPorRol(rol);
            if (suscripciones.length === 0) return;

            const payload = JSON.stringify(payloadData);

            for (const sub of suscripciones) {
                try {
                    await webpush.sendNotification(sub.suscripcion_json, payload);
                } catch (err) {
                    if (err.statusCode === 410) {
                        await this.repository.eliminarSuscripcion(sub.id);
                    }
                }
            }
        } catch (error) {
            console.error('Error en enviarARol:', error);
        }
    }
}

module.exports = new NotificacionPushService();


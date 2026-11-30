/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * LOGGER — LaSierra360 ERP
 * Usa pino en producción (JSON estructurado) y pino-pretty en desarrollo.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Niveles:   trace | debug | info | warn | error | fatal
 * Producción: JSON por stdout → capturado por Docker / systemd
 * Desarrollo: salida coloreada legible en consola
 */

const pino = require('pino');

const isProduction = process.env.NODE_ENV === 'production';

const logger = pino(
    {
        level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
        // En producción serializamos timestamps epoch para que
        // los agregadores de logs (Loki, Datadog, etc.) los indexen bien.
        timestamp: pino.stdTimeFunctions.isoTime,
        // Campos base que aparecen en TODOS los logs
        base: {
            app: 'lasierra360-erp',
            env: process.env.NODE_ENV || 'development',
        },
        // Redactar campos sensibles que nunca deben aparecer en logs
        redact: {
            paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'body.password',
                'body.contrasena',
                'body.token',
            ],
            censor: '[REDACTED]',
        },
    },
    isProduction
        ? undefined // stdout en producción → Docker lo recoge
        : pino.transport({
              target: 'pino-pretty',
              options: {
                  colorize: true,
                  translateTime: 'SYS:HH:MM:ss',
                  ignore: 'pid,hostname,app,env',
                  messageFormat: '{msg}',
              },
          })
);

module.exports = logger;

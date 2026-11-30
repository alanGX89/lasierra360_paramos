/**
 * ═══════════════════════════════════════════════════════════════════════
 * HELPER: createTestApp
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Crea una instancia de Express completamente configurada para tests,
 * idéntica a server.js PERO sin:
 *   - app.listen()       → supertest abre su propio puerto efímero
 *   - CalendarioNotificador (cron) → no se necesita en tests
 *   - Rate limiting estricto → se suaviza para no limitar los tests
 *
 * USO:
 *   const { app } = await createTestApp();
 *   const res = await request(app).get('/api/health');
 *
 * La función es idempotente: si se llama varias veces en la misma sesión
 * de Jest (maxWorkers:1), reutiliza la instancia ya creada.
 */

const express    = require('express');
const session    = require('express-session');
const helmet     = require('helmet');
const cors       = require('cors');
const compression = require('compression');
const path       = require('path');

const { initializeModularSystem } = require('../../src/backend/init');
const db = require('../../src/backend/config/database');

// Singleton: una sola app por proceso Jest
let _app = null;

async function createTestApp() {
    if (_app) return { app: _app, db };

    const app = express();
    const rootDir = path.join(__dirname, '../..');

    // ─── Seguridad ────────────────────────────────────────────────────
    app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

    // CORS abierto en tests (todo origen permitido)
    app.use(cors({ origin: true, credentials: true }));

    // Compresión
    app.use(compression({ level: 6, threshold: 1024 }));

    // ─── Parseo de body ───────────────────────────────────────────────
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ extended: true }));

    // ─── Sesiones ─────────────────────────────────────────────────────
    // Cookie no-secure para tests HTTP (no HTTPS)
    app.use(session({
        secret: 'test-session-secret-lasierra360',
        resave: false,
        saveUninitialized: false,
        rolling: true,
        cookie: {
            secure:   false,   // HTTP en tests
            httpOnly: true,
            sameSite: 'lax',
            maxAge:   8 * 60 * 1000,
        },
    }));

    // ─── Endpoints inline (replicados de server.js) ───────────────────
    app.get('/api/health', async (req, res) => {
        const start = Date.now();
        let dbStatus = 'ok';
        let dbError  = null;
        try {
            await db.query('SELECT 1');
        } catch (err) {
            dbStatus = 'error';
            dbError  = err.message;
        }
        const healthy = dbStatus === 'ok';
        res.status(healthy ? 200 : 503).json({
            status:  healthy ? 'ok' : 'degraded',
            db:      dbStatus,
            uptime:  Math.floor(process.uptime()),
            latency: Date.now() - start,
            ...(dbError && { dbError }),
        });
    });

    app.get('/api/session', (req, res) => {
        if (req.session?.userId) {
            res.json({
                authenticated: true,
                user: {
                    id:       req.session.userId,
                    username: req.session.username,
                    rol:      req.session.rol,
                },
            });
        } else {
            res.json({ authenticated: false, user: null });
        }
    });

    app.post('/api/logout', (req, res) => {
        req.session.destroy(() => res.json({ success: true }));
    });

    // ─── Sistema modular (rutas ERP) ──────────────────────────────────
    // initializeModularSystem corre migraciones y conecta repositories/services/controllers.
    // El CalendarioNotificador inicia el cron internamente; como no llamamos
    // startServer(), el proceso no queda bloqueado.
    const { setupRoutes } = await initializeModularSystem();
    setupRoutes(app);

    // ─── Error handler global ─────────────────────────────────────────
    // eslint-disable-next-line no-unused-vars
    app.use((err, req, res, next) => {
        res.status(err.status || err.statusCode || 500).json({
            success: false,
            error:   err.message || 'Error interno',
        });
    });

    _app = app;
    return { app, db };
}

module.exports = { createTestApp };

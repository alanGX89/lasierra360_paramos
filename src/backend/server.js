/**
 * ═══════════════════════════════════════════════════════════════════════
 * SISTEMA ERP AGRICOLA - LaSierra360
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Servidor backend principal del sistema integrado de gestion agricola
 * que incluye:
 *
 * 1. Gestion de Ordenes de Aplicacion
 * 2. Sistema de Mapas Interactivos (LotMapper)
 * 3. Autenticacion basada en roles
 * 4. API RESTful completa
 *
 * Base de datos: PostgreSQL
 *
 * @author Sistema LaSierra360
 * @version 3.0.0
 * @date 2026-01-29
 */

// ═══════════════════════════════════════════════════════════════════════
// IMPORTACION DE DEPENDENCIAS
// ═══════════════════════════════════════════════════════════════════════

const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const logger = require('./config/logger');
const deployment = require('./config/deployment');

// Sistema Modular ERP (PostgreSQL)
const { initializeModularSystem, initializeDefaultUsers, closeSystem } = require('./init');

// Conexion a PostgreSQL
const db = require('./config/database');

// ═══════════════════════════════════════════════════════════════════════
// CONFIGURACION GLOBAL
// ═══════════════════════════════════════════════════════════════════════

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_TIMEOUT = 8 * 60 * 1000; // 8 minutos de inactividad
const isProduction = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET;

if (isProduction && !sessionSecret) {
    throw new Error('SESSION_SECRET es obligatorio en produccion');
}

// ═══════════════════════════════════════════════════════════════════════
// MIDDLEWARES DE SEGURIDAD (Produccion)
// ═══════════════════════════════════════════════════════════════════════

if (isProduction) {
    app.set('trust proxy', 1);
}

app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    // Por defecto helmet manda Referrer-Policy: no-referrer, y OpenStreetMap
    // bloquea (403) los tiles pedidos sin Referer. Este valor manda solo el
    // origen (https://lasierra360...), sin rutas ni datos de la URL.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// CORS: solo permite el origen configurado en CORS_ORIGIN (o localhost en dev)
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map(o => o.trim());

// Compresión gzip/brotli para todas las respuestas >= 1KB
// Reduce hasta 70% el tamaño de JSON grandes (listas de OA, inventario)
app.use(compression({
    level: 6,           // equilibrio entre CPU y compresión
    threshold: 1024,    // solo comprimir respuestas > 1KB
}));

app.use(cors({
    origin: function (origin, callback) {
        // Permitir peticiones sin origin (curl, Postman, misma-origen)
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        logger.warn({ origin }, 'CORS: origen bloqueado');
        callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: 'Demasiados intentos de inicio de sesion. Intente en 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
});

app.use('/api/', apiLimiter);
app.use('/api/auth/login', loginLimiter);

// ═══════════════════════════════════════════════════════════════════════
// MIDDLEWARES GLOBALES
// ═══════════════════════════════════════════════════════════════════════

/**
 * Middleware para parsear JSON.
 * Límite en 25MB — en la práctica, la app móvil sí envía las fotos y el
 * audio de un monitoreo como base64 dentro del JSON
 * (ver POST /api/monitoreo/evaluaciones), así que el límite tiene que
 * cubrir varios hallazgos con foto + una nota de voz en una sola subida.
 */
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

app.use(session({
    name: deployment.mapsOnly ? 'agroparamo.sid' : 'connect.sid',
    store: new pgSession({ pool: db.pool, tableName: 'session' }),
    secret: sessionSecret || 'dev-session-secret',
    resave: false, saveUninitialized: false, rolling: true,
    cookie: { secure: isProduction, httpOnly: true, sameSite: 'lax', maxAge: SESSION_TIMEOUT }
}));
app.use(require('./middlewares/deploymentAccess'));
app.get('/deployment.js', (req, res) => {
    const { mapsOnly, appName } = deployment;
    res.set('Cache-Control', 'no-store').type('application/javascript')
        .send(`window.APP_DEPLOYMENT=${JSON.stringify({ mapsOnly, appName })};document.documentElement.dataset.appProfile=${JSON.stringify(deployment.profile)};`);
});

/**
 * Servir archivos estaticos
 * - /public - Librerias y assets
 * - /frontend - Archivos del frontend
 */
const rootDir = path.join(__dirname, '../..');
// Silenciar 404 de favicon — el browser siempre lo pide en hard-refresh
app.get('/favicon.ico', (req, res) => res.status(204).end());
app.use('/public', express.static(path.join(rootDir, 'public')));
app.use('/frontend', express.static(path.join(rootDir, 'src/frontend')));
// Soporte para nginx que monta la app bajo /erp (ej: lasierra360.hswaretecnologia.com/erp)
app.use('/erp/frontend', express.static(path.join(rootDir, 'src/frontend')));
app.use('/erp/public',   express.static(path.join(rootDir, 'public')));
// Ortofotos COG — HTTP Range requests habilitados por defecto en express.static
app.use('/rasters', express.static(path.join(rootDir, 'uploads/rasters'), {
    setHeaders: (res) => { res.set('Accept-Ranges', 'bytes'); }
}));
// Teselas de ortofotos (pirámide {z}/{x}/{y}.png generada con gdal2tiles) —
// cachear agresivo, cada tesela es inmutable una vez generada.
app.use('/tiles', express.static(path.join(rootDir, 'uploads/tiles'), {
    maxAge: '30d',
}));
// GeoJSON estáticos (polígonos exportados de DXF, etc.)
app.use('/static/geojson', express.static(path.join(rootDir, 'uploads/geojson')));
// Capa "Hidrografía / agua" (JRC Global Surface Water, recortada y ya
// procesada como PNG con transparencia — ver uploads/hidrografia/README).
app.use('/static/hidrografia', express.static(path.join(rootDir, 'uploads/hidrografia'), {
    maxAge: '30d',
}));
// Capas de amenaza climática del INRA/SINACAR (inundación, sequía, helada,
// granizo, CUMAT) — descargadas y actualizadas por RiesgosInraService.
// maxAge corto porque el archivo se pisa solo una vez al mes.
app.use('/static/riesgos-inra', express.static(path.join(rootDir, 'uploads/riesgos_inra'), {
    maxAge: '1d',
}));

// Servir Service Worker desde la raiz (necesario para alcance global)
// Cache-Control: no-cache es OBLIGATORIO para que el browser detecte
// actualizaciones del SW sin que el usuario tenga que hacer hard-refresh.
app.get('/sw.js', (req, res) => {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    res.sendFile(path.join(rootDir, 'src/frontend/sw.js'));
});

/**
 * Configuracion de sesiones con expiracion automatica
 * - Tiempo de vida: 8 minutos de inactividad
 * - Rolling: true = resetea el timeout en cada peticion
 */

// ═══════════════════════════════════════════════════════════════════════
// MIDDLEWARES DE AUTENTICACION Y PERMISOS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Middleware: requireAuth
 * Verifica que el usuario este autenticado
 */
function requireAuth(req, res, next) {
    if (req.session && req.session.userId) {
        next();
    } else {
        res.status(401).json({ error: 'No autorizado. Por favor inicie sesion.' });
    }
}

/**
 * Middleware: requireMapEditor
 * Verifica que el usuario tenga permisos de edicion de mapas
 */
function requireMapEditor(req, res, next) {
    if (req.session && req.session.userId) {
        const { tienePermiso } = require('./config/roles');
        if (tienePermiso(req.session.rol, 'mapas:editar')) {
            next();
        } else {
            res.status(403).json({
                error: 'No tiene permisos para editar mapas.'
            });
        }
    } else {
        res.status(401).json({ error: 'No autorizado. Por favor inicie sesion.' });
    }
}

// ═══════════════════════════════════════════════════════════════════════
// ENDPOINT DE SESIÓN (requerido por navigation.js, index.html, ordenes.js)
// ═══════════════════════════════════════════════════════════════════════

/**
 * GET /api/session
 * Verifica si hay sesión activa y devuelve datos del usuario
 * Este endpoint es usado por el frontend para verificar autenticación
 */
app.get('/api/session', async (req, res) => {
    try {
        if (req.session && req.session.userId) {
            // La foto/firma son opcionales: si la columna aún no existe no debe romper la sesión
            let fotoUrl = '';
            let firmaUrl = '';
            try {
                const datos = await db.query('SELECT foto_url, firma_url FROM usuarios WHERE id = $1', [req.session.userId]);
                fotoUrl = (datos.rows[0] && datos.rows[0].foto_url) || '';
                firmaUrl = (datos.rows[0] && datos.rows[0].firma_url) || '';
            } catch (e) { /* migración 025/051 pendiente */ }

            // Sesión activa - devolver datos del usuario
            res.json({
                authenticated: true,
                user: {
                    id: req.session.userId,
                    username: req.session.username,
                    nombreCompleto: req.session.nombreCompleto,
                    rol: req.session.rol,
                    fotoUrl,
                    firmaUrl,
                    permisos: req.session.permisos || []
                }
            });
        } else {
            // Sin sesión activa
            res.json({
                authenticated: false,
                user: null
            });
        }
    } catch (error) {
        logger.error({ err: error }, 'Error en /api/session');
        res.json({
            authenticated: false,
            user: null,
            error: error.message
        });
    }
});

/**
 * GET /api/health
 * Health check completo: verifica proceso + conexión real a PostgreSQL.
 * Usado por Docker healthcheck, Coolify, load balancers y monitoreo externo.
 * No requiere autenticación — debe ser accesible públicamente.
 *
 * Respuestas:
 *   200 { status: "ok", db: "ok", uptime: N }
 *   503 { status: "degraded", db: "error", error: "..." }
 */
app.get('/api/health', async (req, res) => {
    const start = Date.now();
    let dbStatus = 'ok';
    let dbError = null;

    try {
        // Verificar que PostgreSQL responde con una query liviana
        await db.query('SELECT 1');
    } catch (err) {
        dbStatus = 'error';
        dbError = err.message;
        logger.error({ err }, 'Health check: PostgreSQL no responde');
    }

    const healthy = dbStatus === 'ok';
    const payload = {
        status:  healthy ? 'ok' : 'degraded',
        db:      dbStatus,
        uptime:  Math.floor(process.uptime()),
        latency: Date.now() - start,
        ts:      new Date().toISOString(),
        ...(dbError && { dbError }),
    };

    res.status(healthy ? 200 : 503).json(payload);
});

/**
 * POST /api/logout
 * Cierra la sesión del usuario (ruta directa sin /auth)
 */
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            logger.error({ err }, 'Error al cerrar sesión');
            return res.status(500).json({ error: 'Error al cerrar sesión' });
        }
        res.json({ success: true, message: 'Sesión cerrada correctamente' });
    });
});

// ═══════════════════════════════════════════════════════════════════════
// RUTAS DE VISTAS HTML
// ═══════════════════════════════════════════════════════════════════════

/**
 * GET /
 * Ruta raiz - Para usuarios ERP redirige a /erp, otros a index.html
 */
app.get('/', (req, res) => {
    if (req.session && req.session.userId) {
        const rolesERP = ['sysadmin', 'gerente', 'tecnico_agronomo', 'administrador', 'tecnico', 'encargado_agronomo', 'auxiliar_agronomo', 'administrativa', 'contador'];
        if (rolesERP.includes(req.session.rol)) {
            res.redirect('/erp');
        } else {
            try { res.sendFile(path.join(rootDir, 'src/frontend/views/index.html')); }
            catch (e) { res.status(500).send('Error cargando la página'); }
        }
    } else {
        res.redirect('/login');
    }
});

/**
 * GET /login
 * Muestra pagina de login (redirige si ya está autenticado)
 */
app.get('/login', (req, res) => {
    if (req.session && req.session.userId) {
        const rolesERP = ['sysadmin', 'gerente', 'tecnico_agronomo', 'administrador', 'tecnico', 'encargado_agronomo', 'auxiliar_agronomo', 'administrativa', 'contador'];
        if (rolesERP.includes(req.session.rol)) {
            res.redirect('/erp');
        } else {
            res.redirect('/');
        }
    } else {
        try { res.sendFile(path.join(rootDir, 'src/frontend/views/login.html')); }
        catch (e) { res.status(500).send('Error cargando la página de login'); }
    }
});

/**
 * GET /ordenes
 * Muestra la vista de ordenes creadas
 */
app.get('/ordenes', (req, res) => {
    if (req.session && req.session.userId) {
        try { res.sendFile(path.join(rootDir, 'src/frontend/views/ordenes.html')); }
        catch (e) { res.status(500).send('Error cargando la página'); }
    } else {
        res.redirect('/login');
    }
});

/**
 * GET /orden/nueva
 * Muestra el formulario completo de creacion de orden
 * Usado desde el ERP para acceder al formulario con todas las funcionalidades
 */
app.get('/orden/nueva', (req, res) => {
    if (req.session && req.session.userId) {
        try { res.sendFile(path.join(rootDir, 'src/frontend/views/index.html')); }
        catch (e) { res.status(500).send('Error cargando la página'); }
    } else {
        res.redirect('/login');
    }
});

/**
 * GET /erp
 * Muestra la interfaz ERP con navegacion por rol
 */
app.get('/erp', (req, res) => {
    if (req.session && req.session.userId) {
        try { res.sendFile(path.join(rootDir, 'src/frontend/views/erp.html')); }
        catch (e) { res.status(500).send('Error cargando el ERP'); }
    } else {
        res.redirect('/login');
    }
});

// ═══════════════════════════════════════════════════════════════════════
// RUTAS DEL SISTEMA DE MAPAS (LOTMAPPER)
// ═══════════════════════════════════════════════════════════════════════

// Ruta a la carpeta de imagenes SVG
const imgMapasPath = path.join(rootDir, 'src/modules/mapas/mapa-interactivo/public/img');

// Configuración de Multer para la subida de SVGs
const storageSvg = multer.diskStorage({
    destination: function (req, file, cb) {
        if (!fs.existsSync(imgMapasPath)) {
            fs.mkdirSync(imgMapasPath, { recursive: true });
        }
        cb(null, imgMapasPath);
    },
    filename: function (req, file, cb) {
        // Generar un nombre seguro basado en el original
        const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_');
        cb(null, `${Date.now()}-${safeName}`);
    }
});

const uploadSvg = multer({
    storage: storageSvg,
    fileFilter: function (req, file, cb) {
        if (file.mimetype === 'image/svg+xml' || file.originalname.toLowerCase().endsWith('.svg')) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten archivos SVG'));
        }
    },
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB tope
});

/**
 * Servir archivos estaticos del sistema de mapas
 */
app.use('/mapas', express.static(path.join(rootDir, 'src/modules/mapas/mapa-interactivo/public')));

/**
 * GET /api/mapas/svg-disponibles
 * Lista archivos SVG disponibles en la carpeta img/
 */
app.get('/api/mapas/svg-disponibles', requireAuth, (req, res) => {
    try {
        if (!fs.existsSync(imgMapasPath)) {
            fs.mkdirSync(imgMapasPath, { recursive: true });
        }

        const archivos = fs.readdirSync(imgMapasPath)
            .filter(file => file.toLowerCase().endsWith('.svg'))
            .map(file => ({
                nombre: file,
                ruta: `/mapas/img/${file}`
            }));

        res.json(archivos);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/mapas/upload-svg
 * Sube un archivo SVG a la carpeta de proyectos
 */
app.post('/api/mapas/upload-svg', requireMapEditor, uploadSvg.single('archivo'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No se subió ningún archivo' });
        }
        res.json({
            success: true,
            nombre: req.file.filename,
            ruta: `/mapas/img/${req.file.filename}`,
            message: 'Archivo SVG subido correctamente'
        });
    } catch (error) {
        res.status(500).json({ error: error.message || 'Error al subir el archivo' });
    }
});

/**
 * GET /api/mapas/proyectos
 * Lista todos los proyectos de mapa activos
 */
app.get('/api/mapas/proyectos', requireAuth, async (req, res) => {
    try {
        const result = await db.query(`
            SELECT p.*,
                   (SELECT COUNT(*) FROM lotes_mapa WHERE proyecto_id = p.id) as total_lotes
            FROM proyectos_mapa p
            WHERE p.activo = TRUE
            ORDER BY p.created_at DESC
        `);

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * GET /api/mapas/proyectos/:id
 * Obtiene un proyecto de mapa especifico
 */
app.get('/api/mapas/proyectos/:id', requireAuth, async (req, res) => {
    try {
        let result = await db.query(
            'SELECT * FROM proyectos_mapa WHERE id = $1 AND activo = TRUE',
            [req.params.id]
        );

        // Auto-crear el proyecto base si no existe (evita 404 en primer uso)
        if (result.rows.length === 0 && req.params.id === '1') {
            result = await db.query(
                `INSERT INTO proyectos_mapa (id, nombre, descripcion, archivo_svg, activo)
                 VALUES (1, 'Finca La Sierra', 'Proyecto cartográfico principal', 'finca-la-sierra.svg', true)
                 ON CONFLICT (id) DO UPDATE SET activo = true
                 RETURNING *`
            );
        }

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Proyecto no encontrado' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/mapas/proyectos
 * Crea un nuevo proyecto de mapa
 */
app.post('/api/mapas/proyectos', requireMapEditor, async (req, res) => {
    try {
        const { nombre, descripcion, archivo_svg, ancho, alto } = req.body;

        if (!nombre || !archivo_svg) {
            return res.status(400).json({ error: 'Nombre y archivo SVG son requeridos' });
        }

        const result = await db.query(`
            INSERT INTO proyectos_mapa (nombre, descripcion, archivo_svg, ancho, alto)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id
        `, [nombre, descripcion || null, archivo_svg, ancho || 816, alto || 1056]);

        res.json({ id: result.rows[0].id, message: 'Proyecto creado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/mapas/proyectos/:id
 * Actualiza un proyecto de mapa
 */
app.put('/api/mapas/proyectos/:id', requireMapEditor, async (req, res) => {
    try {
        const { nombre, descripcion, ancho, alto } = req.body;

        await db.query(`
            UPDATE proyectos_mapa SET
                nombre = COALESCE($1, nombre),
                descripcion = COALESCE($2, descripcion),
                ancho = COALESCE($3, ancho),
                alto = COALESCE($4, alto)
            WHERE id = $5
        `, [nombre || null, descripcion || null, ancho || null, alto || null, req.params.id]);

        res.json({ message: 'Proyecto actualizado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * DELETE /api/mapas/proyectos/:id
 * Elimina un proyecto (soft delete)
 */
app.delete('/api/mapas/proyectos/:id', requireMapEditor, async (req, res) => {
    try {
        await db.query('UPDATE proyectos_mapa SET activo = FALSE WHERE id = $1', [req.params.id]);
        res.json({ message: 'Proyecto eliminado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * GET /api/mapas/proyectos/:proyectoId/lotes
 * Lista lotes de un proyecto
 */
app.get('/api/mapas/proyectos/:proyectoId/lotes', requireAuth, async (req, res) => {
    try {
        const result = await db.query(
            `SELECT lm.*, gl.nombre AS bloque, gl.color AS grupo_color
             FROM lotes_mapa lm
             LEFT JOIN grupos_lotes gl ON gl.id = lm.grupo_id
             WHERE lm.proyecto_id = $1 AND lm.activo ORDER BY lm.id`,
            [req.params.proyectoId]
        );

        const lotes = result.rows
            .map(lote => ({
                ...lote,
                coordenadas: typeof lote.coordenadas === 'string'
                    ? JSON.parse(lote.coordenadas)
                    : lote.coordenadas
            }))
            .filter(lote => Array.isArray(lote.coordenadas) && lote.coordenadas.length >= 3);

        res.json(lotes);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * GET /api/mapas/lotes/:id
 * Obtiene un lote especifico
 *
 * El patron :id(\\d+) restringe esta ruta a IDs numericos para que
 * /api/mapas/lotes/todos (definida en mapasRoutes.js, usada por la app
 * movil) no quede atrapada aqui — Express prioriza rutas por orden de
 * registro y esta ruta inline se registra antes que el router modular.
 */
app.get('/api/mapas/lotes/:id(\\d+)', requireAuth, async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM lotes_mapa WHERE id = $1', [req.params.id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Lote no encontrado' });
        }

        const lote = result.rows[0];
        lote.coordenadas = typeof lote.coordenadas === 'string'
            ? JSON.parse(lote.coordenadas)
            : lote.coordenadas;

        res.json(lote);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/mapas/proyectos/:proyectoId/lotes
 * Crea un lote en un proyecto
 */
app.post('/api/mapas/proyectos/:proyectoId/lotes', requireMapEditor, async (req, res) => {
    try {
        const { nombre, coordenadas, color, color_relleno, opacidad, grosor, geometria, metadatos, grupo_id } = req.body;

        if (!nombre || !coordenadas) {
            return res.status(400).json({ error: 'Nombre y coordenadas son requeridos' });
        }

        const result = await db.query(`
            INSERT INTO lotes_mapa (proyecto_id, nombre, grupo_id, coordenadas, color, color_relleno, opacidad, grosor, metadatos, geometria, area_ha)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING id
        `, [
            req.params.proyectoId,
            nombre,
            grupo_id || null,
            JSON.stringify(coordenadas),
            color || '#2e7d32',
            color_relleno || '#0f172a',
            opacidad !== undefined && opacidad !== null ? opacidad : 0,
            grosor || 2,
            metadatos ? JSON.stringify(metadatos) : '{}',
            geometria ? JSON.stringify(geometria) : null,
            Number.isFinite(parseFloat(metadatos?.area_ha)) ? parseFloat(metadatos.area_ha) : null
        ]);

        res.json({ id: result.rows[0].id, message: 'Lote creado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/mapas/lotes/:id
 * Actualiza un lote
 */
app.put('/api/mapas/lotes/:id', requireMapEditor, async (req, res) => {
    try {
        const { nombre, coordenadas, color, color_relleno, opacidad, grosor, geometria, metadatos, grupo_id, area_ha } = req.body;

        await db.query(`
            UPDATE lotes_mapa SET
                nombre        = COALESCE($1, nombre),
                grupo_id      = COALESCE($2, grupo_id),
                coordenadas   = COALESCE($3, coordenadas),
                color         = COALESCE($4, color),
                color_relleno = COALESCE($5, color_relleno),
                opacidad      = COALESCE($6, opacidad),
                grosor        = COALESCE($7, grosor),
                metadatos     = CASE WHEN $8::text IS NOT NULL THEN $8::jsonb ELSE metadatos END,
                geometria     = CASE WHEN $9::text IS NOT NULL THEN $9::jsonb ELSE geometria END,
                area_ha       = COALESCE($10, area_ha)
            WHERE id = $11
        `, [
            nombre || null,
            grupo_id !== undefined ? grupo_id : null,
            coordenadas ? JSON.stringify(coordenadas) : null,
            color || null,
            color_relleno || null,
            opacidad !== undefined && opacidad !== null ? opacidad : null,
            grosor || null,
            metadatos ? JSON.stringify(metadatos) : null,
            geometria ? JSON.stringify(geometria) : null,
            Number.isFinite(parseFloat(area_ha)) ? parseFloat(area_ha) : null,
            req.params.id
        ]);

        res.json({ message: 'Lote actualizado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * DELETE /api/mapas/lotes/:id
 * Elimina un lote
 */
app.delete('/api/mapas/lotes/:id', requireMapEditor, async (req, res) => {
    try {
        // Baja lógica: el lote deja de verse pero conserva su historial (órdenes, siembras)
        const r = await db.query(
            `UPDATE lotes_mapa SET activo = FALSE, baja_por = $2, baja_en = NOW(), updated_at = NOW()
              WHERE id = $1 AND activo RETURNING id, nombre`,
            [req.params.id, req.session.userId]
        );
        if (!r.rows.length) return res.status(404).json({ error: 'Lote no encontrado o ya dado de baja' });
        await db.query(
            `INSERT INTO lotes_mapa_auditoria (lote_id, nombre, accion, usuario_id) VALUES ($1, $2, 'baja', $3)`,
            [r.rows[0].id, r.rows[0].nombre, req.session.userId]
        );
        res.json({ message: 'Lote dado de baja', id: r.rows[0].id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * GET /api/mapas/grupos
 * Lista todos los bloques (grupos de lotes)
 */
app.get('/api/mapas/grupos', requireAuth, async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM grupos_lotes ORDER BY nombre');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/mapas/grupos
 * Crea un nuevo bloque
 */
app.post('/api/mapas/grupos', requireMapEditor, async (req, res) => {
    try {
        const { nombre, color, descripcion } = req.body;
        if (!nombre) return res.status(400).json({ error: 'Nombre es requerido' });
        
        const result = await db.query(
            'INSERT INTO grupos_lotes (nombre, color, descripcion) VALUES ($1, $2, $3) RETURNING *',
            [nombre, color || '#2e7d32', descripcion || null]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * GET /api/lotes-mapa/para-oa
 * Devuelve todos los lotes de lotes_mapa agrupados por zona (bloque).
 * Usado por el formulario de OA para selección de lotes.
 * Respuesta: { zonas: { "Bloque A": [...], "Sin bloque": [...] }, total: N }
 */
app.get('/api/lotes-mapa/para-oa', requireAuth, async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                lm.id,
                lm.nombre,
                COALESCE(gl.nombre, 'Sin bloque') AS zona,
                lm.metadatos,
                COALESCE((lm.metadatos->>'area_ha')::numeric, 0)  AS area_ha,
                lm.metadatos->>'cultivo'                          AS cultivo,
                lm.metadatos->>'variedad'                         AS variedad,
                lm.metadatos->>'responsable'                      AS responsable
            FROM lotes_mapa lm
            LEFT JOIN grupos_lotes gl ON lm.grupo_id = gl.id
            WHERE lm.activo
            ORDER BY gl.nombre NULLS LAST, lm.nombre
        `);

        // Agrupar por zona (bloque)
        const zonas = {};
        for (const row of result.rows) {
            const zona = row.zona || 'Sin bloque';
            if (!zonas[zona]) zonas[zona] = [];
            zonas[zona].push({
                id:          row.id,
                nombre:      row.nombre,
                zona,
                area_ha:     parseFloat(row.area_ha) || 0,
                cultivo:     row.cultivo  || '',
                variedad:    row.variedad || '',
                responsable: row.responsable || ''
            });
        }

        res.json({ zonas, total: result.rows.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════════════════════════════
// MIDDLEWARE GLOBAL DE ERROR
// Debe registrarse DESPUÉS de todas las rutas.
// Express lo reconoce como error handler por tener 4 parámetros.
// ═══════════════════════════════════════════════════════════════════════

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    // Errores de CORS generados por el middleware anterior
    if (err.message === 'Not allowed by CORS') {
        return res.status(403).json({ error: 'Origen no permitido' });
    }

    // Errores de parseo de JSON (body malformado)
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ error: 'El cuerpo de la solicitud supera el límite permitido (10 MB)' });
    }

    const status = err.status || err.statusCode || 500;

    logger.error({
        err: {
            message: err.message,
            stack:   err.stack,
            code:    err.code,
        },
        req: {
            method: req.method,
            url:    req.originalUrl,
            userId: req.session?.userId,
        },
    }, 'Error no controlado capturado por el handler global');

    res.status(status).json({
        success: false,
        error: isProduction
            ? 'Error interno del servidor'
            : err.message,
    });
});

// ═══════════════════════════════════════════════════════════════════════
// INICIAR SERVIDOR
// ═══════════════════════════════════════════════════════════════════════

async function startServer() {
    try {
        // Inicializar sistema modular ERP (conecta a PostgreSQL)
        const { services, setupRoutes } = await initializeModularSystem();

        // Configurar rutas del sistema modular
        setupRoutes(app);

        // Inicializar usuarios ERP por defecto (no fatal si falla)
        try {
            if (deployment.mapsOnly) {
                await require('./services/bootstrapMapAdmin')(services.usuarioService);
            } else {
                await initializeDefaultUsers(services.usuarioService);
            }
        } catch (userInitErr) {
            if (deployment.mapsOnly) throw userInitErr;
            logger.warn({ err: userInitErr }, 'initializeDefaultUsers falló (no crítico) — el servidor continúa');
        }

        // Escuchar en todas las interfaces (0.0.0.0) para acceso desde red local
        app.listen(PORT, '0.0.0.0', () => {
            logger.info({
                port: PORT,
                env:  process.env.NODE_ENV || 'development',
                cors: allowedOrigins,
            }, 'LaSierra360 ERP iniciado');
        });

        // Manejar cierre graceful
        process.on('SIGINT', async () => {
            logger.info('SIGINT recibido — cerrando conexiones...');
            await closeSystem();
            process.exit(0);
        });

        process.on('SIGTERM', async () => {
            logger.info('SIGTERM recibido — cerrando conexiones...');
            await closeSystem();
            process.exit(0);
        });

        // Capturar promesas rechazadas no manejadas
        process.on('unhandledRejection', (reason) => {
            logger.error({ reason }, 'unhandledRejection — promesa rechazada sin catch');
        });

        process.on('uncaughtException', (err) => {
            logger.fatal({ err }, 'uncaughtException — el proceso se cerrará');
            process.exit(1);
        });

    } catch (err) {
        logger.fatal({ err }, '❌ Error crítico iniciando sistema');
        process.exit(1);
    }
}

// Iniciar servidor
startServer();

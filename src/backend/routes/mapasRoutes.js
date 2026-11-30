/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: MAPAS DE LOTES - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints para proyectos cartográficos y lotes dibujados:
 *
 *   GET  /api/mapas/proyectos/:id          - Obtener proyecto por ID
 *   GET  /api/mapas/proyectos/:id/lotes    - Listar lotes de un proyecto
 *   POST /api/mapas/proyectos/:id/lotes    - Crear lote en un proyecto
 *   PUT  /api/mapas/lotes/:id              - Actualizar lote existente
 *   DELETE /api/mapas/lotes/:id            - Eliminar lote
 *
 * @version 1.0.0
 */

const express = require('express');
const { requireAuth } = require('../middlewares/auth');
const { PERMISOS, tienePermiso } = require('../config/roles');
const db = require('../config/database');
const multer = require('multer');
const { execFile } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

// Multer para rasters — guarda directo en uploads/rasters/
const rastersDir = path.join(__dirname, '../../../uploads/rasters');
if (!fs.existsSync(rastersDir)) fs.mkdirSync(rastersDir, { recursive: true });

const uploadRaster = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, rastersDir),
        filename: (req, file, cb) => cb(null, file.originalname),
    }),
    limits: { fileSize: 2 * 1024 * 1024 * 1024 }, // 2 GB
    fileFilter: (req, file, cb) => {
        if (/\.(tif|tiff)$/i.test(file.originalname)) cb(null, true);
        else cb(new Error('Solo se aceptan archivos GeoTIFF (.tif / .tiff)'));
    },
});

// Multer en memoria — el PDF nunca se guarda en disco permanentemente
const uploadPdf = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
            cb(null, true);
        } else {
            cb(new Error('Solo se aceptan archivos PDF'));
        }
    },
});

const router = express.Router();

// Todas las rutas de mapas requieren autenticación
router.use(requireAuth);

// ─── GET /api/mapas/proyectos/:id ─────────────────────────────────────────────
// Devuelve la información del proyecto cartográfico
router.get('/proyectos/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await db.query(
            'SELECT id, nombre, descripcion, archivo_svg, activo, created_at FROM proyectos_mapa WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error('[mapasRoutes] GET proyectos/:id error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener proyecto' });
    }
});

// ─── GET /api/mapas/proyectos/:id/lotes ───────────────────────────────────────
// Devuelve todos los lotes de un proyecto
router.get('/proyectos/:id/lotes', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await db.query(
            `SELECT
                lm.id, lm.proyecto_id, lm.nombre, lm.coordenadas,
                lm.color, lm.color_relleno, lm.opacidad,
                COALESCE(lm.grosor, 2)      AS grosor,
                COALESCE(lm.metadatos, '{}') AS metadatos,
                lm.grupo_id, gl.nombre AS bloque, gl.color AS grupo_color,
                lm.created_at
             FROM lotes_mapa lm
             LEFT JOIN grupos_lotes gl ON gl.id = lm.grupo_id
             WHERE lm.proyecto_id = $1 AND lm.activo
             ORDER BY lm.id ASC`,
            [id]
        );

        res.json(result.rows);
    } catch (err) {
        console.error('[mapasRoutes] GET proyectos/:id/lotes error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener lotes' });
    }
});

// ─── POST /api/mapas/proyectos/:id/lotes ──────────────────────────────────────
// Crea un nuevo lote en el proyecto
router.post('/proyectos/:id/lotes', async (req, res) => {
    try {
        const { id } = req.params;
        const {
            nombre,
            coordenadas,
            color = '#c62828',
            color_relleno = '#0f172a',
            opacidad = 0.35,
            grosor = 2,
            metadatos = {},
            grupo_id = null
        } = req.body;

        if (!nombre || !coordenadas) {
            return res.status(400).json({
                success: false,
                message: 'nombre y coordenadas son requeridos'
            });
        }

        const result = await db.query(
            `INSERT INTO lotes_mapa
                (proyecto_id, nombre, coordenadas, color, color_relleno, opacidad, grosor, metadatos, grupo_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING id, proyecto_id, nombre, coordenadas, color, color_relleno, opacidad, grosor, metadatos, grupo_id`,
            [id, nombre, JSON.stringify(coordenadas), color, color_relleno, opacidad, grosor, JSON.stringify(metadatos), grupo_id]
        );

        // El frontend espera { id, ... } directamente (no anidado en data)
        res.status(201).json({ success: true, id: result.rows[0].id, ...result.rows[0] });
    } catch (err) {
        console.error('[mapasRoutes] POST proyectos/:id/lotes error:', err.message);
        res.status(500).json({ success: false, message: 'Error al crear lote' });
    }
});

// ─── PUT /api/mapas/lotes/:id ─────────────────────────────────────────────────
// Actualiza un lote existente (coordenadas, estilo o metadatos)
router.put('/lotes/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const {
            nombre,
            coordenadas,
            color,
            color_relleno,
            opacidad,
            grosor,
            metadatos,
            grupo_id
        } = req.body;

        // Construir SET dinámico solo con los campos enviados
        const campos = [];
        const valores = [];
        let idx = 1;

        if (nombre       !== undefined) { campos.push(`nombre = $${idx++}`);        valores.push(nombre); }
        if (coordenadas  !== undefined) { campos.push(`coordenadas = $${idx++}`);   valores.push(JSON.stringify(coordenadas)); }
        if (color        !== undefined) { campos.push(`color = $${idx++}`);          valores.push(color); }
        if (color_relleno!== undefined) { campos.push(`color_relleno = $${idx++}`); valores.push(color_relleno); }
        if (opacidad     !== undefined) { campos.push(`opacidad = $${idx++}`);       valores.push(opacidad); }
        if (grosor       !== undefined) { campos.push(`grosor = $${idx++}`);         valores.push(grosor); }
        if (metadatos    !== undefined) { campos.push(`metadatos = $${idx++}`);      valores.push(JSON.stringify(metadatos)); }
        if (grupo_id     !== undefined) { campos.push(`grupo_id = $${idx++}`);       valores.push(grupo_id); }

        if (campos.length === 0) {
            return res.status(400).json({ success: false, message: 'No hay campos para actualizar' });
        }

        campos.push(`updated_at = NOW()`);
        valores.push(id);

        const result = await db.query(
            `UPDATE lotes_mapa SET ${campos.join(', ')} WHERE id = $${idx} RETURNING *`,
            valores
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Lote no encontrado' });
        }

        res.json({ success: true, data: result.rows[0] });
    } catch (err) {
        console.error('[mapasRoutes] PUT lotes/:id error:', err.message);
        res.status(500).json({ success: false, message: 'Error al actualizar lote' });
    }
});

// ─── DELETE /api/mapas/lotes/:id ──────────────────────────────────────────────
// Baja lógica del lote (conserva historial de órdenes y siembras)
router.delete('/lotes/:id', async (req, res) => {
    try {
        if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_EDITAR)) {
            return res.status(403).json({ success: false, message: 'No tiene permisos para editar mapas.' });
        }
        const { id } = req.params;
        const result = await db.query(
            `UPDATE lotes_mapa SET activo = FALSE, baja_por = $2, baja_en = NOW(), updated_at = NOW()
              WHERE id = $1 AND activo RETURNING id, nombre`,
            [id, req.session.userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Lote no encontrado o ya dado de baja' });
        }
        await db.query(
            `INSERT INTO lotes_mapa_auditoria (lote_id, nombre, accion, usuario_id) VALUES ($1, $2, 'baja', $3)`,
            [result.rows[0].id, result.rows[0].nombre, req.session.userId]
        );

        res.json({ success: true, id: result.rows[0].id });
    } catch (err) {
        console.error('[mapasRoutes] DELETE lotes/:id error:', err.message);
        res.status(500).json({ success: false, message: 'Error al eliminar lote' });
    }
});

// ─── GET /api/mapas/lotes/todos ───────────────────────────────────────────────
// Para la app móvil Flutter: devuelve TODOS los lotes de todos los proyectos.
// Acepta ?since=ISO_TIMESTAMP para delta sync (solo lotes modificados desde esa fecha).
router.get('/lotes/todos', async (req, res) => {
    try {
        const { since } = req.query;
        const query = since
            ? `SELECT id, proyecto_id, nombre, coordenadas, color, color_relleno,
                      COALESCE(opacidad, 0.35) AS opacidad,
                      COALESCE(grosor, 2)      AS grosor,
                      COALESCE(metadatos, '{}') AS metadatos,
                      activo, updated_at
               FROM lotes_mapa WHERE activo AND updated_at > $1 ORDER BY id`
            : `SELECT id, proyecto_id, nombre, coordenadas, color, color_relleno,
                      COALESCE(opacidad, 0.35) AS opacidad,
                      COALESCE(grosor, 2)      AS grosor,
                      COALESCE(metadatos, '{}') AS metadatos,
                      activo, updated_at
               FROM lotes_mapa WHERE activo ORDER BY id`;

        const result = await db.query(query, since ? [since] : []);
        res.json({
            data:      result.rows,
            timestamp: new Date().toISOString(),
            total:     result.rows.length
        });
    } catch (err) {
        console.error('[mapasRoutes] GET /lotes/todos error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener lotes' });
    }
});

// ─── GET /api/mapas/tecnicos ──────────────────────────────────────────────────
// Devuelve usuarios con rol técnico (para el selector del formulario de lotes)
// Requiere solo autenticación, no permiso de gestión de usuarios
router.get('/tecnicos', async (req, res) => {
    try {
        const result = await db.query(
            `SELECT id, nombre_completo, username
             FROM usuarios
             WHERE rol IN ('tecnico', 'encargado_agronomo') AND activo = true
             ORDER BY nombre_completo`,
            []
        );
        res.json(result.rows);
    } catch (err) {
        console.error('[mapasRoutes] GET /tecnicos error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener técnicos' });
    }
});

// ─── GET /api/mapas/tecnicos-agronomos ────────────────────────────────────────
// Para la app móvil: usuarios con rol tecnico_agronomo, usados en la pantalla
// de administrador para elegir a quién vincular un dispositivo.
router.get('/tecnicos-agronomos', async (req, res) => {
    try {
        const result = await db.query(
            `SELECT id, nombre_completo, username
             FROM usuarios
             WHERE rol = 'tecnico_agronomo' AND activo = true
             ORDER BY nombre_completo`,
            []
        );
        res.json(result.rows);
    } catch (err) {
        console.error('[mapasRoutes] GET /tecnicos-agronomos error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener técnicos agrónomos' });
    }
});

// ─── Jobs en memoria para procesamiento asíncrono de PDFs ────────────────────
// Mapa { jobId -> { status, result, error, expiresAt } }
// Los jobs se limpian automáticamente 5 minutos después de completarse.
const _pdfJobs = new Map();

function _limpiarJobsExpirados() {
    const ahora = Date.now();
    for (const [id, job] of _pdfJobs) {
        if (job.expiresAt && job.expiresAt < ahora) _pdfJobs.delete(id);
    }
}

function _correrPython(args, onDone) {
    const scriptPath = path.join(__dirname, '../scripts/extraer_pdf_geo.py');
    const python = process.platform === 'win32' ? 'python' : 'python3';
    execFile(python, [scriptPath, ...args], { timeout: 60000, maxBuffer: 50 * 1024 * 1024 }, onDone);
}

function _lanzarProcesoPdf(jobId, tmpPath) {
    const job = _pdfJobs.get(jobId);

    // Fase 1: extraer polígono (rápido, modo 'geo')
    _correrPython([tmpPath, 'geo'], (err, stdout, stderr) => {
        if (!job) return;
        job.expiresAt = Date.now() + 5 * 60 * 1000;

        if (err) {
            try {
                const p = JSON.parse(stdout);
                if (p.error) { job.geoStatus = 'error'; job.error = p.error; return; }
            } catch (_) {}
            job.geoStatus = 'error';
            job.error = 'Error al extraer datos del PDF';
            return;
        }
        let geojson;
        try { geojson = JSON.parse(stdout); } catch (e) {
            job.geoStatus = 'error'; job.error = 'Respuesta inválida del extractor'; return;
        }
        if (geojson.error) { job.geoStatus = 'error'; job.error = geojson.error; return; }
        job.geoStatus = 'done';
        job.geo = geojson;

        // Fase 2: renderizar imagen (lento, modo 'imagen') — arranca en paralelo
        _correrPython([tmpPath, 'imagen'], (err2, stdout2) => {
            try { fs.unlinkSync(tmpPath); } catch (_) {}
            if (!job) return;
            if (err2) { job.imgStatus = 'error'; return; }
            try {
                const parsed = JSON.parse(stdout2);
                job.imgStatus = 'done';
                job.img = parsed;
            } catch (_) { job.imgStatus = 'error'; }
        });
    });
}

// ─── POST /api/mapas/importar-pdf ────────────────────────────────────────────
// Recibe el PDF, lo encola para procesamiento y devuelve un jobId de inmediato.
router.post('/importar-pdf', uploadPdf.single('pdf'), (req, res) => {
    if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_CREAR)) {
        return res.status(403).json({ success: false, message: 'Sin permiso para importar lotes al mapa' });
    }
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'No se recibió ningún archivo PDF' });
    }

    const jobId = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const tmpPath = path.join(os.tmpdir(), `${jobId}_${req.file.originalname}`);

    try {
        fs.writeFileSync(tmpPath, req.file.buffer);
    } catch (e) {
        return res.status(500).json({ success: false, message: 'Error al guardar el archivo temporalmente' });
    }

    _pdfJobs.set(jobId, { geoStatus: 'pending', imgStatus: 'pending', geo: null, img: null, error: null, expiresAt: null });
    _lanzarProcesoPdf(jobId, tmpPath);
    _limpiarJobsExpirados();

    res.json({ success: true, jobId });
});

// ─── GET /api/mapas/importar-pdf/:jobId ──────────────────────────────────────
// Polling: devuelve el estado del job (pending | done | error).
router.get('/importar-pdf/:jobId', (req, res) => {
    if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_CREAR)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }

    const job = _pdfJobs.get(req.params.jobId);
    if (!job) return res.status(404).json({ success: false, message: 'Job no encontrado o expirado' });

    if (job.geoStatus === 'error') return res.json({ success: false, status: 'error', message: job.error });
    if (job.geoStatus === 'pending') return res.json({ success: true, status: 'pending' });

    // Polígono listo — devolver geo + estado de imagen
    const imgStatus = job.imgStatus; // 'pending' | 'done' | 'error'
    const resp = { success: true, status: 'done', data: job.geo, imgStatus };
    if (imgStatus === 'done' && job.img) resp.imgData = job.img;
    if (imgStatus === 'done') _pdfJobs.delete(req.params.jobId); // liberar solo cuando imagen también terminó
    res.json(resp);
});

// ─── POST /api/mapas/rasters ─────────────────────────────────────────────────
// Sube un GeoTIFF COG al servidor. Acepta archivos grandes (hasta 2 GB).
router.post('/rasters', uploadRaster.single('raster'), (req, res) => {
    if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_CREAR)) {
        if (req.file) try { fs.unlinkSync(req.file.path); } catch (_) {}
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'No se recibió ningún archivo' });

    const stat = fs.statSync(req.file.path);
    res.json({
        success: true,
        nombre: req.file.originalname,
        url: `/rasters/${req.file.originalname}`,
        tamano_mb: (stat.size / 1024 / 1024).toFixed(1),
    });
});

// ─── DELETE /api/mapas/rasters/:nombre ───────────────────────────────────────
router.delete('/rasters/:nombre', (req, res) => {
    if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_CREAR)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }
    const filePath = path.join(rastersDir, path.basename(req.params.nombre));
    try {
        fs.unlinkSync(filePath);
        res.json({ success: true });
    } catch (e) {
        res.status(404).json({ success: false, message: 'Archivo no encontrado' });
    }
});

// ─── GET /api/mapas/rasters ──────────────────────────────────────────────────
// Lista los archivos GeoTIFF disponibles en uploads/rasters/
router.get('/rasters', (req, res) => {
    const rastersDir = path.join(__dirname, '../../../uploads/rasters');
    try {
        if (!fs.existsSync(rastersDir)) return res.json({ success: true, data: [] });
        const archivos = fs.readdirSync(rastersDir)
            .filter(f => /\.(tif|tiff)$/i.test(f))
            .map(f => {
                const stat = fs.statSync(path.join(rastersDir, f));
                return {
                    nombre: f,
                    url: `/rasters/${f}`,
                    tamano_mb: (stat.size / 1024 / 1024).toFixed(1),
                };
            });
        res.json({ success: true, data: archivos });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Error listando rasters' });
    }
});

// Multer para PNG georreferenciados (imagen + bounds calculados en el
// navegador a partir de un world file .pgw/.wld) — se guardan en la misma
// carpeta que los GeoTIFF porque ya está servida como estática en /rasters.
const uploadPng = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, rastersDir),
        filename: (req, file, cb) => cb(null, file.originalname),
    }),
    limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB — un PNG ya liviano no debería acercarse a esto
    fileFilter: (req, file, cb) => {
        if (/\.png$/i.test(file.originalname)) cb(null, true);
        else cb(new Error('Solo se aceptan archivos PNG'));
    },
});

// ─── POST /api/mapas/png-georef ───────────────────────────────────────────────
// Sube un PNG ya georreferenciado en el navegador (a partir de su world file)
// y guarda sus bounds en un .json al lado, para poder listarlo después.
router.post('/png-georef', uploadPng.single('png'), (req, res) => {
    if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_CREAR)) {
        if (req.file) try { fs.unlinkSync(req.file.path); } catch (_) {}
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'No se recibió ningún archivo PNG' });

    let bounds;
    try {
        bounds = JSON.parse(req.body.bounds || '{}');
        const { south, west, north, east } = bounds;
        if ([south, west, north, east].some(v => typeof v !== 'number' || Number.isNaN(v))) {
            throw new Error('bounds incompletos');
        }
    } catch (e) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
        return res.status(400).json({ success: false, message: 'bounds inválidos: se esperan south, west, north, east (números)' });
    }

    const jsonPath = path.join(rastersDir, req.file.originalname.replace(/\.png$/i, '.json'));
    fs.writeFileSync(jsonPath, JSON.stringify({ bounds }, null, 2));

    const stat = fs.statSync(req.file.path);
    res.json({
        success: true,
        nombre: req.file.originalname,
        url: `/rasters/${req.file.originalname}`,
        bounds,
        tamano_mb: (stat.size / 1024 / 1024).toFixed(1),
    });
});

// ─── GET /api/mapas/png-georef ─────────────────────────────────────────────────
// Lista los PNG georreferenciados disponibles (los que tienen su .json de bounds)
router.get('/png-georef', (req, res) => {
    try {
        if (!fs.existsSync(rastersDir)) return res.json({ success: true, data: [] });
        const archivos = fs.readdirSync(rastersDir)
            .filter(f => /\.png$/i.test(f))
            .map(f => {
                const jsonPath = path.join(rastersDir, f.replace(/\.png$/i, '.json'));
                if (!fs.existsSync(jsonPath)) return null; // PNG sin bounds — no se puede mostrar
                let bounds;
                try { bounds = JSON.parse(fs.readFileSync(jsonPath, 'utf8')).bounds; } catch (_) { return null; }
                const stat = fs.statSync(path.join(rastersDir, f));
                return {
                    nombre: f,
                    url: `/rasters/${f}`,
                    bounds,
                    tamano_mb: (stat.size / 1024 / 1024).toFixed(1),
                };
            })
            .filter(Boolean);
        res.json({ success: true, data: archivos });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Error listando PNG georreferenciados' });
    }
});

// ─── DELETE /api/mapas/png-georef/:nombre ─────────────────────────────────────
router.delete('/png-georef/:nombre', (req, res) => {
    if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_CREAR)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }
    const nombre = path.basename(req.params.nombre);
    try {
        fs.unlinkSync(path.join(rastersDir, nombre));
        try { fs.unlinkSync(path.join(rastersDir, nombre.replace(/\.png$/i, '.json'))); } catch (_) {}
        res.json({ success: true });
    } catch (e) {
        res.status(404).json({ success: false, message: 'Archivo no encontrado' });
    }
});

// ─── Capas de teselas (ortofotos en pirámide {z}/{x}/{y}.png) ────────────────
// El registro lo escribe scripts/generar_teselas.js al terminar de generar
// una pirámide con gdal2tiles. Son capas PERMANENTES: el mapa principal las
// carga solas al iniciar (ver mapas.js → configurarMapa), no hace falta
// volver a activarlas cada vez que se abre el mapa.
const tilesDir = path.join(__dirname, '../../../uploads/tiles');
const tilesRegistroPath = path.join(tilesDir, 'registro.json');

function _leerRegistroTiles() {
    try {
        if (!fs.existsSync(tilesRegistroPath)) return [];
        return JSON.parse(fs.readFileSync(tilesRegistroPath, 'utf8'));
    } catch (_) { return []; }
}

// ─── GET /api/mapas/tiles ──────────────────────────────────────────────────
router.get('/tiles', (req, res) => {
    res.json({ success: true, data: _leerRegistroTiles() });
});

// ─── DELETE /api/mapas/tiles/:nombre ───────────────────────────────────────
// Solo quita la capa del registro (deja de cargarse en el mapa). No borra los
// archivos de teselas del disco — eso se limpia a mano si hace falta espacio.
router.delete('/tiles/:nombre', (req, res) => {
    if (!tienePermiso(req.session.rol, PERMISOS.MAPAS_CREAR)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }
    const registro = _leerRegistroTiles().filter(c => c.nombre !== req.params.nombre);
    fs.mkdirSync(tilesDir, { recursive: true });
    fs.writeFileSync(tilesRegistroPath, JSON.stringify(registro, null, 2));
    res.json({ success: true });
});

module.exports = router;

/**
 * Servidor Express para múltiples mapas de lotes
 */

const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

const dbPath = path.join(__dirname, '..', 'database', 'lotes.db');
const db = new Database(dbPath);

// Habilitar foreign keys
db.pragma('foreign_keys = ON');

// Ruta a la carpeta de imágenes
const imgPath = path.join(__dirname, '..', 'public', 'img');

// ============================================
// API - ARCHIVOS SVG DISPONIBLES
// ============================================

// Listar archivos SVG disponibles en la carpeta img
app.get('/api/svg-disponibles', (req, res) => {
    try {
        // Asegurar que la carpeta existe
        if (!fs.existsSync(imgPath)) {
            fs.mkdirSync(imgPath, { recursive: true });
        }

        // Leer archivos SVG
        const archivos = fs.readdirSync(imgPath)
            .filter(file => file.toLowerCase().endsWith('.svg'))
            .map(file => ({
                nombre: file,
                ruta: `/img/${file}`
            }));

        res.json(archivos);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// API - PROYECTOS
// ============================================

// Listar todos los proyectos
app.get('/api/proyectos', (req, res) => {
    try {
        const proyectos = db.prepare(`
            SELECT p.*, COUNT(l.id) as total_lotes
            FROM proyectos p
            LEFT JOIN lotes l ON p.id = l.proyecto_id
            WHERE p.activo = 1
            GROUP BY p.id
            ORDER BY p.created_at DESC
        `).all();
        res.json(proyectos);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Obtener un proyecto
app.get('/api/proyectos/:id', (req, res) => {
    try {
        const proyecto = db.prepare('SELECT * FROM proyectos WHERE id = ?').get(req.params.id);
        if (!proyecto) {
            return res.status(404).json({ error: 'Proyecto no encontrado' });
        }
        res.json(proyecto);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Crear proyecto seleccionando un archivo SVG existente
app.post('/api/proyectos', (req, res) => {
    try {
        const { nombre, descripcion, archivo_svg, ancho, alto } = req.body;

        if (!nombre || !archivo_svg) {
            return res.status(400).json({ error: 'Nombre y archivo SVG son requeridos' });
        }

        // Verificar que el archivo existe
        const archivoPath = path.join(imgPath, archivo_svg);
        if (!fs.existsSync(archivoPath)) {
            return res.status(400).json({ error: 'El archivo SVG no existe en la carpeta img' });
        }

        const stmt = db.prepare(`
            INSERT INTO proyectos (nombre, descripcion, archivo_svg, ancho, alto)
            VALUES (?, ?, ?, ?, ?)
        `);

        const result = stmt.run(
            nombre,
            descripcion || null,
            archivo_svg,
            ancho || 816,
            alto || 1056
        );

        res.json({
            id: result.lastInsertRowid,
            message: 'Proyecto creado'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Actualizar proyecto
app.put('/api/proyectos/:id', (req, res) => {
    try {
        const { nombre, descripcion, ancho, alto } = req.body;

        const stmt = db.prepare(`
            UPDATE proyectos SET
                nombre = COALESCE(?, nombre),
                descripcion = COALESCE(?, descripcion),
                ancho = COALESCE(?, ancho),
                alto = COALESCE(?, alto)
            WHERE id = ?
        `);

        const result = stmt.run(
            nombre || null,
            descripcion || null,
            ancho || null,
            alto || null,
            req.params.id
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Proyecto no encontrado' });
        }

        res.json({ message: 'Proyecto actualizado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Eliminar proyecto (soft delete)
app.delete('/api/proyectos/:id', (req, res) => {
    try {
        const result = db.prepare('UPDATE proyectos SET activo = 0 WHERE id = ?').run(req.params.id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Proyecto no encontrado' });
        }

        res.json({ message: 'Proyecto eliminado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// API - LOTES (por proyecto)
// ============================================

// Listar lotes de un proyecto
app.get('/api/proyectos/:proyectoId/lotes', (req, res) => {
    try {
        const lotes = db.prepare(`
            SELECT * FROM lotes
            WHERE proyecto_id = ?
            ORDER BY id
        `).all(req.params.proyectoId);

        lotes.forEach(lote => {
            lote.coordenadas = JSON.parse(lote.coordenadas);
        });

        res.json(lotes);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Obtener un lote
app.get('/api/lotes/:id', (req, res) => {
    try {
        const lote = db.prepare('SELECT * FROM lotes WHERE id = ?').get(req.params.id);

        if (!lote) {
            return res.status(404).json({ error: 'Lote no encontrado' });
        }

        lote.coordenadas = JSON.parse(lote.coordenadas);
        res.json(lote);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Crear lote en un proyecto
app.post('/api/proyectos/:proyectoId/lotes', (req, res) => {
    try {
        const { nombre, coordenadas, color, color_relleno, opacidad } = req.body;

        const stmt = db.prepare(`
            INSERT INTO lotes (proyecto_id, nombre, coordenadas, color, color_relleno, opacidad)
            VALUES (?, ?, ?, ?, ?, ?)
        `);

        const result = stmt.run(
            req.params.proyectoId,
            nombre,
            JSON.stringify(coordenadas),
            color || '#e94560',
            color_relleno || '#2d4769',
            opacidad || 0.3
        );

        res.json({
            id: result.lastInsertRowid,
            message: 'Lote creado'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Actualizar lote
app.put('/api/lotes/:id', (req, res) => {
    try {
        const { nombre, coordenadas, color, color_relleno, opacidad } = req.body;

        const stmt = db.prepare(`
            UPDATE lotes SET
                nombre = COALESCE(?, nombre),
                coordenadas = COALESCE(?, coordenadas),
                color = COALESCE(?, color),
                color_relleno = COALESCE(?, color_relleno),
                opacidad = COALESCE(?, opacidad)
            WHERE id = ?
        `);

        const result = stmt.run(
            nombre || null,
            coordenadas ? JSON.stringify(coordenadas) : null,
            color || null,
            color_relleno || null,
            opacidad || null,
            req.params.id
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Lote no encontrado' });
        }

        res.json({ message: 'Lote actualizado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Eliminar lote
app.delete('/api/lotes/:id', (req, res) => {
    try {
        const result = db.prepare('DELETE FROM lotes WHERE id = ?').run(req.params.id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Lote no encontrado' });
        }

        res.json({ message: 'Lote eliminado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// INICIAR SERVIDOR
// ============================================

app.listen(PORT, () => {
    console.log(`
    =============================================
    Servidor en http://localhost:${PORT}
    =============================================

    Páginas:
    - Inicio:      http://localhost:${PORT}/
    - Ver Mapa:    http://localhost:${PORT}/mapa.html?id=1
    - Editor:      http://localhost:${PORT}/editor.html?id=1
    - Administrar: http://localhost:${PORT}/admin.html

    API Proyectos:
    - GET    /api/proyectos
    - GET    /api/proyectos/:id
    - POST   /api/proyectos
    - PUT    /api/proyectos/:id
    - DELETE /api/proyectos/:id

    API Lotes:
    - GET    /api/proyectos/:id/lotes
    - POST   /api/proyectos/:id/lotes
    - PUT    /api/lotes/:id
    - DELETE /api/lotes/:id

    API Archivos:
    - GET    /api/svg-disponibles
    `);
});

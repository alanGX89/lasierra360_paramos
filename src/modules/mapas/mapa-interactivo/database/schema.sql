-- Esquema para múltiples mapas/proyectos
-- SQLite

DROP TABLE IF EXISTS lotes;
DROP TABLE IF EXISTS proyectos;

-- Tabla de proyectos/mapas
CREATE TABLE proyectos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    archivo_svg VARCHAR(255) NOT NULL,      -- Nombre del archivo SVG
    ancho INTEGER DEFAULT 816,               -- Ancho del SVG
    alto INTEGER DEFAULT 1056,               -- Alto del SVG
    activo BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de lotes (relacionada con proyecto)
CREATE TABLE lotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proyecto_id INTEGER NOT NULL,
    nombre VARCHAR(50) NOT NULL,
    coordenadas TEXT NOT NULL,
    color VARCHAR(20) DEFAULT '#e94560',
    color_relleno VARCHAR(20) DEFAULT '#2d4769',
    opacidad DECIMAL(3,2) DEFAULT 0.3,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (proyecto_id) REFERENCES proyectos(id) ON DELETE CASCADE
);

-- Índices
CREATE INDEX idx_lotes_proyecto ON lotes(proyecto_id);
CREATE INDEX idx_lotes_nombre ON lotes(nombre);
CREATE INDEX idx_proyectos_activo ON proyectos(activo);

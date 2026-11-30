-- ==============================================================================
-- MIGRACIÓN: REPORTE DE TRACTORES
-- ERP LaSierra360
-- ==============================================================================

CREATE TABLE IF NOT EXISTS reportes_tractor (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tractor_identificador VARCHAR(50) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'OPERATIVO',
    motivo TEXT,
    foto_url VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Índices para búsqueda
CREATE INDEX IF NOT EXISTS idx_reportes_tractor_usuario ON reportes_tractor(usuario_id);
CREATE INDEX IF NOT EXISTS idx_reportes_tractor_estado ON reportes_tractor(estado);
CREATE INDEX IF NOT EXISTS idx_reportes_tractor_fecha ON reportes_tractor(created_at DESC);

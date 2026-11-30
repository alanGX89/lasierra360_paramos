-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 004: MÓDULO DE PRECIPITACIONES (LLUVIA)
-- ═══════════════════════════════════════════════════════════════════════════════

-- Tabla de Registro de Precipitaciones
CREATE TABLE IF NOT EXISTS registro_precipitaciones (
    id SERIAL PRIMARY KEY,
    fecha DATE NOT NULL,
    pluviometro VARCHAR(255) NOT NULL,
    precipitacion DECIMAL(10, 2) NOT NULL,
    
    -- Auditoría de creación
    creado_por_id INTEGER REFERENCES usuarios(id),
    creado_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Borrado Lógico
    eliminado BOOLEAN DEFAULT FALSE,
    eliminado_por_id INTEGER REFERENCES usuarios(id),
    eliminado_at TIMESTAMP WITH TIME ZONE
);

-- Índices para mejorar la velocidad de consulta
CREATE INDEX IF NOT EXISTS idx_precipitaciones_fecha ON registro_precipitaciones(fecha);
CREATE INDEX IF NOT EXISTS idx_precipitaciones_pluviometro ON registro_precipitaciones(pluviometro);
CREATE INDEX IF NOT EXISTS idx_precipitaciones_eliminado ON registro_precipitaciones(eliminado);

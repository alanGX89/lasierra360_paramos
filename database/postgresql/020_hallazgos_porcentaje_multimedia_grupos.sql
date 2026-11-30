-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 020: % de incidencia por hallazgo + evidencia por grupo (fotos/audio)
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- La app móvil ahora califica cada hallazgo por porcentaje (0-100) en vez de
-- Bajo/Medio/Alto, y permite subir hasta 2 fotos + 1 nota de voz por cada uno
-- de los 4 grupos del monitoreo (Lepidópteros, Enfermedades, Otras Plagas,
-- Malezas), además de la foto individual por hallazgo que ya existía.
--
-- `nivel` se mantiene en la tabla (ya no se escribe desde la app, pero el
-- histórico existente sigue siendo válido para reportes viejos).

ALTER TABLE hallazgos_fitosanitarios
    ADD COLUMN IF NOT EXISTS porcentaje NUMERIC(5,2);

CREATE TABLE IF NOT EXISTS multimedia_grupo_fitosanitario (
    id             SERIAL PRIMARY KEY,
    evaluacion_id  INTEGER REFERENCES evaluaciones_fitosanitarias(id) ON DELETE CASCADE,
    grupo          VARCHAR(20) NOT NULL, -- 'lepidoptero' | 'enfermedad' | 'otra_plaga' | 'maleza'
    foto1_url      VARCHAR(300),
    foto1_lat      DOUBLE PRECISION,
    foto1_lng      DOUBLE PRECISION,
    foto2_url      VARCHAR(300),
    foto2_lat      DOUBLE PRECISION,
    foto2_lng      DOUBLE PRECISION,
    audio_url      VARCHAR(300),
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_multimedia_grupo_evaluacion_id ON multimedia_grupo_fitosanitario(evaluacion_id);

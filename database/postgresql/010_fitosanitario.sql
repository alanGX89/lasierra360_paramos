-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 010: Módulo de Evaluación Fitosanitaria (app móvil)
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Recibe las evaluaciones de campo (plagas, enfermedades, malezas) capturadas
-- offline en la app Flutter y sincronizadas por el técnico agrónomo.
--

CREATE TABLE IF NOT EXISTS evaluaciones_fitosanitarias (
    id               SERIAL PRIMARY KEY,
    local_uuid       VARCHAR(36) UNIQUE NOT NULL,
    lote_id          INTEGER REFERENCES lotes_mapa(id),
    lote_nombre      VARCHAR(100),
    evaluador        VARCHAR(100),
    tecnico_id       INTEGER REFERENCES usuarios(id),
    fecha            DATE,
    hora_recepcion   TIME,
    estadio          VARCHAR(100),
    variedad         VARCHAR(100),
    estado_cultivo   VARCHAR(20),
    recomendaciones  TEXT,
    firma_evaluador  VARCHAR(100),
    created_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hallazgos_fitosanitarios (
    id            SERIAL PRIMARY KEY,
    evaluacion_id INTEGER REFERENCES evaluaciones_fitosanitarias(id) ON DELETE CASCADE,
    tipo          VARCHAR(20),   -- 'plaga' | 'enfermedad' | 'maleza'
    nombre        VARCHAR(150),
    nivel         VARCHAR(10),   -- 'Bajo' | 'Medio' | 'Alto'
    observaciones TEXT
);

CREATE TABLE IF NOT EXISTS fotos_fitosanitarias (
    id            SERIAL PRIMARY KEY,
    hallazgo_id   INTEGER REFERENCES hallazgos_fitosanitarios(id) ON DELETE CASCADE,
    url           VARCHAR(300),
    lat           DOUBLE PRECISION,
    lng           DOUBLE PRECISION,
    precision_gps REAL,
    timestamp_gps TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_hallazgos_evaluacion_id ON hallazgos_fitosanitarios(evaluacion_id);
CREATE INDEX IF NOT EXISTS idx_fotos_hallazgo_id ON fotos_fitosanitarias(hallazgo_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_lote_id ON evaluaciones_fitosanitarias(lote_id);

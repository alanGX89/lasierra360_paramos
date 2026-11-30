-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 013: Sistema de Tareas Fitosanitarias
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Permite al técnico agrónomo (Franklin) asignar tareas de campo al auxiliar
-- agrónomo y hacer seguimiento. El estado "Retrasado" es calculado en runtime:
-- pendiente + fecha_limite < CURRENT_DATE → nunca almacenado.
--

CREATE TABLE IF NOT EXISTS tareas_fitosanitarias (
    id               SERIAL PRIMARY KEY,
    lote_id          INTEGER REFERENCES lotes_mapa(id),
    lote_nombre      VARCHAR(100),
    titulo           VARCHAR(200) NOT NULL,
    descripcion      TEXT,
    tipo             VARCHAR(50)  NOT NULL, -- 'evaluacion' | 'aplicacion' | 'monitoreo' | 'otro'
    prioridad        VARCHAR(10)  NOT NULL DEFAULT 'media', -- 'alta' | 'media' | 'baja'
    estado           VARCHAR(20)  NOT NULL DEFAULT 'pendiente', -- 'pendiente' | 'en_proceso' | 'completado' | 'cancelado'
    fecha_asignacion DATE         NOT NULL DEFAULT CURRENT_DATE,
    fecha_limite     DATE         NOT NULL,
    asignado_por_id  INTEGER REFERENCES usuarios(id),
    asignado_a_id    INTEGER REFERENCES usuarios(id),
    evaluacion_id    INTEGER REFERENCES evaluaciones_fitosanitarias(id),
    notas_cierre     TEXT,
    created_at       TIMESTAMPTZ  DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tareas_lote_id        ON tareas_fitosanitarias(lote_id);
CREATE INDEX IF NOT EXISTS idx_tareas_asignado_a     ON tareas_fitosanitarias(asignado_a_id);
CREATE INDEX IF NOT EXISTS idx_tareas_estado         ON tareas_fitosanitarias(estado);
CREATE INDEX IF NOT EXISTS idx_tareas_fecha_limite   ON tareas_fitosanitarias(fecha_limite);

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_tareas_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_tareas_updated_at
    BEFORE UPDATE ON tareas_fitosanitarias
    FOR EACH ROW EXECUTE FUNCTION update_tareas_updated_at();

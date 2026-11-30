-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 016: Recorridos fitosanitarios
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Persiste el track GPS y los waypoints acumulados en la pantalla de navegación
-- offline de la app Flutter. Un row por sesión de navegación; los puntos van
-- en JSONB para evitar explosión de filas con miles de coordenadas.
--

CREATE TABLE IF NOT EXISTS recorridos_fitosanitarios (
    id             SERIAL PRIMARY KEY,
    tarea_id       INTEGER REFERENCES tareas_fitosanitarias(id) ON DELETE SET NULL,
    evaluacion_id  INTEGER REFERENCES evaluaciones_fitosanitarias(id) ON DELETE SET NULL,
    usuario_id     INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    puntos         JSONB NOT NULL DEFAULT '[]',
    waypoints      JSONB NOT NULL DEFAULT '[]',
    iniciado_en    TIMESTAMPTZ,
    finalizado_en  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recorridos_tarea      ON recorridos_fitosanitarios(tarea_id);
CREATE INDEX IF NOT EXISTS idx_recorridos_evaluacion ON recorridos_fitosanitarios(evaluacion_id);
CREATE INDEX IF NOT EXISTS idx_recorridos_usuario    ON recorridos_fitosanitarios(usuario_id);

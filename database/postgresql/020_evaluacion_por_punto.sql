-- ═══════════════════════════════════════════════════════════════════════════════
-- 020 — Una evaluación por punto de visita
--
-- Una tarea puede tener varios puntos (puntos_gps). Cada punto se evalúa con su
-- propia planilla; la tarea se completa cuando todos los puntos tienen
-- evaluación. Antes, la primera evaluación cerraba la tarea entera.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE evaluaciones_fitosanitarias
    ADD COLUMN IF NOT EXISTS tarea_id       INTEGER REFERENCES tareas_fitosanitarias(id),
    ADD COLUMN IF NOT EXISTS punto_indice   SMALLINT,          -- 0-based, posición en tareas.puntos_gps
    ADD COLUMN IF NOT EXISTS punto_etiqueta VARCHAR(100),
    ADD COLUMN IF NOT EXISTS punto_lat      DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS punto_lng      DOUBLE PRECISION;

CREATE INDEX IF NOT EXISTS idx_evaluaciones_tarea ON evaluaciones_fitosanitarias (tarea_id);

-- Tareas cerradas con la lógica vieja: la evaluación vinculada queda como punto 0
UPDATE evaluaciones_fitosanitarias e
   SET tarea_id = t.id, punto_indice = 0
  FROM tareas_fitosanitarias t
 WHERE t.evaluacion_id = e.id AND e.tarea_id IS NULL;

-- Progreso por tarea: cuántos puntos tiene y cuáles ya se evaluaron
CREATE OR REPLACE VIEW v_tareas_progreso AS
SELECT t.id AS tarea_id,
       GREATEST(COALESCE(jsonb_array_length(t.puntos_gps), 0), 1)            AS puntos_total,
       COALESCE(json_agg(DISTINCT e.punto_indice) FILTER (WHERE e.punto_indice IS NOT NULL), '[]'::json) AS puntos_evaluados,
       COUNT(DISTINCT e.punto_indice) FILTER (WHERE e.punto_indice IS NOT NULL) AS puntos_hechos,
       COUNT(e.id)                                                            AS evaluaciones_count
FROM tareas_fitosanitarias t
LEFT JOIN evaluaciones_fitosanitarias e ON e.tarea_id = t.id
GROUP BY t.id;

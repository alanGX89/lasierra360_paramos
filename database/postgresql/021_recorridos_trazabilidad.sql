-- ═══════════════════════════════════════════════════════════════════════════════
-- 021 — Recorridos: trazabilidad completa
--   * local_uuid: la app graba el recorrido offline y lo sube cuando hay señal;
--     los reintentos no deben duplicar.
--   * tipo: 'tarea' (navegación de una tarea asignada) | 'libre' (el auxiliar
--     activa su propio recorrido sin tarea).
--   * distancia_m / duracion_s: calculados al recibir, para listar sin abrir el JSON.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE recorridos_fitosanitarios
    ADD COLUMN IF NOT EXISTS local_uuid  VARCHAR(36),
    ADD COLUMN IF NOT EXISTS tipo        VARCHAR(10) NOT NULL DEFAULT 'tarea',
    ADD COLUMN IF NOT EXISTS titulo      VARCHAR(200),
    ADD COLUMN IF NOT EXISTS distancia_m NUMERIC(12,1),
    ADD COLUMN IF NOT EXISTS duracion_s  INTEGER,
    ADD COLUMN IF NOT EXISTS n_puntos    INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS uq_recorridos_local_uuid
    ON recorridos_fitosanitarios (local_uuid) WHERE local_uuid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_recorridos_inicio ON recorridos_fitosanitarios (iniciado_en DESC);

-- Rellenar métricas de los recorridos ya existentes
UPDATE recorridos_fitosanitarios r SET
    n_puntos   = COALESCE(jsonb_array_length(r.puntos), 0),
    duracion_s = CASE WHEN r.iniciado_en IS NOT NULL AND r.finalizado_en IS NOT NULL
                      THEN EXTRACT(EPOCH FROM (r.finalizado_en - r.iniciado_en))::int END
WHERE r.n_puntos IS NULL;

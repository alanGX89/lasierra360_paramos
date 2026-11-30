-- ═══════════════════════════════════════════════════════════════════════════════
-- 019 — Evaluaciones fitosanitarias: trazabilidad del lote resuelto
--
-- La app móvil guarda evaluaciones offline con el lote_id que tenía en ese
-- momento. Si los lotes se reimportan (IDs nuevos), ese id apunta a otro lote.
-- El backend ahora valida lote_id contra lote_nombre y, si no coinciden,
-- resuelve por nombre. Estas columnas dejan constancia de lo que pasó.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE evaluaciones_fitosanitarias
    ADD COLUMN IF NOT EXISTS lote_id_original INTEGER,        -- lo que mandó la app
    ADD COLUMN IF NOT EXISTS lote_resolucion   VARCHAR(20),    -- 'id' | 'nombre' | 'sin_lote'
    ADD COLUMN IF NOT EXISTS lote_conflicto    TEXT;           -- detalle legible cuando hubo discrepancia

CREATE INDEX IF NOT EXISTS idx_evaluaciones_lote_conflicto
    ON evaluaciones_fitosanitarias (id) WHERE lote_conflicto IS NOT NULL;

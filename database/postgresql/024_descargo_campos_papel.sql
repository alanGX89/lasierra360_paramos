-- ═══════════════════════════════════════════════════════════════════════════════
-- 024 — DESCARGO DE AGROQUÍMICOS: campos que ya existen en el formulario de papel
-- Aditiva e idempotente.
--
-- Del análisis de los formularios físicos (DES-INV-/26-XX): boquilla, caudal
-- Lt/Ha y tiempo/humedad (descriptivo, ej. "NOCHE") no tenían columna. La dosis
-- por producto (dosis_real) ya existía en descargos_productos desde antes.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE descargos_agroquimicos
    ADD COLUMN IF NOT EXISTS boquilla VARCHAR(50),
    ADD COLUMN IF NOT EXISTS caudal_lt_ha NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS tiempo_humedad VARCHAR(30);

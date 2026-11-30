-- ═══════════════════════════════════════════════════════════════════════════════
-- 030 — CHOFERES POR MÁQUINA
-- Idempotente. Una máquina (propia o alquilada) tiene varios choferes; el
-- descargo registra máquina y chofer por cada área aplicada.
-- Lista de nombres: ["Juan Pérez", "Luis Rojas"]. Los choferes no necesitan
-- usuario en el sistema.
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE tractores
    ADD COLUMN IF NOT EXISTS choferes JSONB NOT NULL DEFAULT '[]'::jsonb;

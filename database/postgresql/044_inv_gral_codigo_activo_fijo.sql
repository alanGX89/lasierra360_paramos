-- ═══════════════════════════════════════════════════════════════════════════════
-- 044 — CÓDIGO DE ACTIVO FIJO (Inventario General)
-- Idempotente. Campo nuevo, manual, independiente del código interno progresivo
-- (RV-TAL-027) que el sistema sigue generando solo. Este lo escribe la persona
-- (ej. el número de placa/etiqueta contable del bien), puede quedar vacío.
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS codigo_activo_fijo VARCHAR(40);

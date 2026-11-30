-- ═══════════════════════════════════════════════════════════════════════════════
-- 047 — INVENTARIO GENERAL: Fabricante y dimensiones (ficha técnica)
-- Idempotente. También la aplica init.js al arrancar el servidor.
-- Texto libre (no numérico) porque cada equipo puede anotar la unidad distinto
-- (ej. "129 Kg", "90 cm"), igual que el resto de los datos técnicos del módulo.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS fabricante VARCHAR(100);
ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS peso VARCHAR(30);
ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS altura VARCHAR(30);
ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS ancho VARCHAR(30);
ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS largo VARCHAR(30);

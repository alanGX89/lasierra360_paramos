-- ═══════════════════════════════════════════════════════════════════════════════
-- 029 — MAPA DE APLICACIÓN DEL DESCARGO
-- Idempotente. Guarda el mapa del descargo tal como lo arma el técnico:
-- recetas de tanque (productos + dosis + caudal + color), las áreas dibujadas
-- con su receta, y las hectáreas por lote escritas a mano.
-- Formato: { version: 3, recetas: [...], formas: [...], haDeclaradas: {...} }
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE descargos_agroquimicos
    ADD COLUMN IF NOT EXISTS mapa_aplicacion JSONB;

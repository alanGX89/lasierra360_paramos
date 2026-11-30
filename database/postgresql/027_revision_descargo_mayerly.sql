-- ═══════════════════════════════════════════════════════════════════════════════
-- 027 — REVISIÓN DEL DESCARGO POR ADMINISTRACIÓN (MAYERLY)
-- Idempotente. Mayerly da el OK al descargo del técnico (validado) o se lo
-- devuelve con un motivo para que lo corrija (vuelve a borrador).
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE descargos_agroquimicos
    ADD COLUMN IF NOT EXISTS validado_por      VARCHAR(150),
    ADD COLUMN IF NOT EXISTS validado_por_id   INTEGER REFERENCES usuarios(id),
    ADD COLUMN IF NOT EXISTS fecha_validacion  TIMESTAMP,
    ADD COLUMN IF NOT EXISTS motivo_rechazo    TEXT,
    ADD COLUMN IF NOT EXISTS rechazado_por     VARCHAR(150),
    ADD COLUMN IF NOT EXISTS rechazado_por_id  INTEGER REFERENCES usuarios(id),
    ADD COLUMN IF NOT EXISTS fecha_rechazo     TIMESTAMP;

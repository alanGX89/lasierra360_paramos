-- ═══════════════════════════════════════════════════════════════════════════════
-- 026 — ÓRDENES DE APLICACIÓN SIN APROBACIÓN GERENCIAL
-- Idempotente. Las órdenes nuevas ya nacen aprobadas al emitirlas el técnico;
-- esta migración pasa a aprobadas las que quedaron esperando a Ricardo, para que
-- Mayerly pueda despacharlas y el auxiliar hacer su descargo.
-- ═══════════════════════════════════════════════════════════════════════════════

UPDATE ordenes
SET estado = 'aprobada',
    fecha_aprobacion = COALESCE(fecha_aprobacion, CURRENT_TIMESTAMP),
    autoriza = COALESCE(NULLIF(autoriza, ''), tecnico)
WHERE estado = 'pendiente';

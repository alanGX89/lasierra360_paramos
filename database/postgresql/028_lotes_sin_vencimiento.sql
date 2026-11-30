-- ═══════════════════════════════════════════════════════════════════════════════
-- 028 — LOTES DE INGRESO SIN FECHA DE VENCIMIENTO
-- Idempotente. El inventario de Mayerly (Excel INV2026) tiene 60 productos con
-- stock y sin fecha de vencimiento. En vez de inventar una fecha, el lote queda
-- con la fecha vacía hasta que se complete. Las consultas de vencimiento ya
-- ignoran los NULL (ver ProductoRepository.obtenerProximosAVencer).
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE lotes_ingreso ALTER COLUMN fecha_vencimiento DROP NOT NULL;

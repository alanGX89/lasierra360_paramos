-- ═══════════════════════════════════════════════════════════════════════════════
-- 041 — PROGRAMA MAESTRO: historial de cambios por lote, con motivo obligatorio
-- El agro se desfasa: fechas y áreas cambian después de armado el plan. Esto
-- no reemplaza la línea base (planes_campania.linea_base, foto al aprobar);
-- es el detalle de QUÉ campo cambió, de qué valor a qué valor, y POR QUÉ —
-- para responder "¿por qué este lote quedó con más/menos hectáreas?".
-- Aditiva e idempotente: no toca datos de otros módulos.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS plan_lotes_historial (
    id              SERIAL PRIMARY KEY,
    plan_lote_id    INTEGER NOT NULL REFERENCES plan_lotes(id) ON DELETE CASCADE,
    campo           VARCHAR(50)  NOT NULL,   -- area_ha, fecha_siembra_est, cultivo, variedad…
    valor_anterior  TEXT,
    valor_nuevo     TEXT,
    motivo          VARCHAR(500) NOT NULL,
    usuario         VARCHAR(150),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_plan_lotes_historial ON plan_lotes_historial (plan_lote_id, created_at DESC);

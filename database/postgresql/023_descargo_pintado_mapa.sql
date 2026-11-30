-- ═══════════════════════════════════════════════════════════════════════════════
-- 023 — DESCARGO DE AGROQUÍMICOS: área pintada en el mapa
-- Aditiva e idempotente.
--
-- El técnico/auxiliar ya no escribe el área a mano — la pinta con el dedo sobre
-- el mapa (difuminado, ancho de franja del equipo), un producto por trazo.
-- area_pintada_ha es el área calculada de esos trazos para ESE producto;
-- pintado_geojson guarda los trazos en sí (color, ancho, puntos lat/lng) para
-- poder redibujarlos después (ej. cuando Mayerly revisa el descargo).
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE descargos_productos
    ADD COLUMN IF NOT EXISTS area_pintada_ha NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS pintado_geojson JSONB;

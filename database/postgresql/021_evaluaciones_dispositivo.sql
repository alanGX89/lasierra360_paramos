-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 021: identificador de dispositivo en las evaluaciones
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Cuando el mismo usuario entra desde dos celulares/tablets distintos, esto
-- permite saber cuál mandó cada evaluación. `dispositivo_id` es un UUID fijo
-- generado una vez en el celular (no cambia entre sincronizaciones);
-- `dispositivo_nombre` es la etiqueta legible que se muestra en el ERP.

ALTER TABLE evaluaciones_fitosanitarias
    ADD COLUMN IF NOT EXISTS dispositivo_id     VARCHAR(36),
    ADD COLUMN IF NOT EXISTS dispositivo_nombre VARCHAR(100);

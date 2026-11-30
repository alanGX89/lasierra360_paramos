-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 015: Punto GPS exacto en tareas fitosanitarias
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Antes una tarea solo apuntaba a un lote entero (polígono). Ahora Franklin
-- puede marcar un punto exacto en el mapa al crear la tarea, para que el
-- auxiliar navegue directo ahí con Google Maps desde el celular.
--

ALTER TABLE tareas_fitosanitarias
    ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;

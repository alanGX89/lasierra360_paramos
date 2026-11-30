-- ═══════════════════════════════════════════════════════════════════════════════
-- 045 — N° EN EL INVENTARIO EN PAPEL, CORRELATIVO Y SIN HUECOS (por propiedad)
-- Idempotente. Reordena el numero_origen de los ítems ACTIVOS de cada propiedad
-- para que queden 1, 2, 3… sin saltos, conservando su orden relativo actual
-- (por su numero_origen de hoy, o por antigüedad si no tenían). Los ítems dados
-- de baja NO se tocan: conservan su último número como dato histórico.
-- Si ya está compacto (como hoy, 1..108 sin huecos), no cambia nada.
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

WITH compactados AS (
    SELECT id, row_number() OVER (PARTITION BY propiedad_id ORDER BY numero_origen NULLS LAST, created_at, id) AS nuevo
    FROM inv_gral_items
    WHERE activo
)
UPDATE inv_gral_items i SET numero_origen = c.nuevo, updated_at = i.updated_at
FROM compactados c
WHERE i.id = c.id AND i.numero_origen IS DISTINCT FROM c.nuevo;

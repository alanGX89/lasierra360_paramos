-- ═══════════════════════════════════════════════════════════════════════════════
-- LIMPIAR FLUJO DE APLICACIONES E INVENTARIO — CONSERVAR MAPAS
-- Borra los datos de prueba de inventario y del flujo OA → NS → DA → DEV para
-- cargar el inventario real desde el Excel. NO toca: mapas (lotes, bloques,
-- proyectos), ortofotos/teselas (están en disco), monitoreo, campañas,
-- precipitaciones, usuarios ni el esquema etl.
--
-- Todo va en una transacción: si al final cambió algo que no debía, se cancela.
--
-- Uso en producción (sacar antes una foto con pg_dump):
--   docker exec -i lasierra360-db psql -U postgres -d LaSierra360 \
--     < database/contingencias/limpiar_flujo_e_inventario_conservar_mapas.sql
-- ═══════════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

-- Lo que NO se debe tocar: se cuenta antes y se exige igual al final
CREATE TEMP TABLE antes AS SELECT
  (SELECT count(*) FROM lotes_mapa) lotes_mapa, (SELECT count(*) FROM grupos_lotes) grupos,
  (SELECT count(*) FROM proyectos_mapa) proyectos, (SELECT count(*) FROM evaluaciones_fitosanitarias) evaluaciones,
  (SELECT count(*) FROM recorridos_fitosanitarios) recorridos, (SELECT count(*) FROM tareas_fitosanitarias) tareas,
  (SELECT count(*) FROM usuarios) usuarios, (SELECT count(*) FROM campanias) campanias,
  (SELECT count(*) FROM registro_precipitaciones) precipitaciones;

-- Flujo de aplicaciones (hijos primero)
DELETE FROM descargos_productos;
DELETE FROM descargos_agroquimicos;
DELETE FROM devoluciones_items;
DELETE FROM devoluciones;
DELETE FROM notas_salida_items;
DELETE FROM notas_salida;
DELETE FROM ordenes;                 -- orden_lotes, orden_productos, orden_operadores en cascada

-- Inventario de prueba
DELETE FROM movimientos_inventario;
DELETE FROM cargas_inventario_items;
DELETE FROM precios_costos_log;
DELETE FROM lotes_ingreso;
DELETE FROM inventario_stock;
DELETE FROM productos;
DELETE FROM cargas_inventario;

-- Numeración de documentos desde cero
UPDATE contadores SET ultimo_numero = 0 WHERE tipo IN ('OA', 'NS', 'DEV', 'DA');

DO $$
DECLARE a record; d record;
BEGIN
  SELECT * INTO a FROM antes;
  SELECT (SELECT count(*) FROM lotes_mapa) lotes_mapa, (SELECT count(*) FROM grupos_lotes) grupos,
         (SELECT count(*) FROM proyectos_mapa) proyectos, (SELECT count(*) FROM evaluaciones_fitosanitarias) evaluaciones,
         (SELECT count(*) FROM recorridos_fitosanitarios) recorridos, (SELECT count(*) FROM tareas_fitosanitarias) tareas,
         (SELECT count(*) FROM usuarios) usuarios, (SELECT count(*) FROM campanias) campanias,
         (SELECT count(*) FROM registro_precipitaciones) precipitaciones INTO d;
  IF a IS DISTINCT FROM d THEN
    RAISE EXCEPTION 'Cambió algo que no debía: antes % / después %', a, d;
  END IF;
END $$;

COMMIT;

\echo '=== Después de la limpieza'
SELECT 'productos' AS tabla, count(*) FROM productos
UNION ALL SELECT 'ordenes', count(*) FROM ordenes
UNION ALL SELECT 'notas_salida', count(*) FROM notas_salida
UNION ALL SELECT 'movimientos_inventario', count(*) FROM movimientos_inventario
UNION ALL SELECT 'lotes_mapa (intacto)', count(*) FROM lotes_mapa
UNION ALL SELECT 'grupos_lotes (intacto)', count(*) FROM grupos_lotes
UNION ALL SELECT 'evaluaciones (intacto)', count(*) FROM evaluaciones_fitosanitarias
UNION ALL SELECT 'usuarios (intacto)', count(*) FROM usuarios;
SELECT tipo, clave, ultimo_numero FROM contadores ORDER BY 1, 2;

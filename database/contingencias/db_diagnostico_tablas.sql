-- Radiografía de la base: cada tabla con sus FKs y cantidad de filas.
-- fk_salientes = 0 y fk_entrantes = 0 → tabla sin relaciones (solo session y contadores lo son por diseño).
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/db_diagnostico_tablas.sql
\pset pager off

SELECT * FROM (
  SELECT
    t.table_name,
    (SELECT count(*) FROM information_schema.table_constraints tc
       WHERE tc.table_name = t.table_name AND tc.constraint_type = 'FOREIGN KEY') AS fk_salientes,
    (SELECT count(*) FROM information_schema.referential_constraints rc
       JOIN information_schema.table_constraints tc2 ON rc.unique_constraint_name = tc2.constraint_name
       WHERE tc2.table_name = t.table_name) AS fk_entrantes,
    (SELECT n_live_tup FROM pg_stat_user_tables s WHERE s.relname = t.table_name) AS filas_aprox
  FROM information_schema.tables t
  WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
) x
ORDER BY (fk_salientes + fk_entrantes), table_name;

\echo '--- Tamaño en disco ---'
SELECT pg_size_pretty(pg_database_size('LaSierra360')) AS base_completa;
SELECT relname AS tabla, pg_size_pretty(pg_total_relation_size(relid)) AS tamano
FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 10;

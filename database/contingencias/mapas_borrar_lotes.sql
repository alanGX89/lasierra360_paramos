-- Borra TODOS los lotes del mapa y reinicia los IDs.
-- Se usa para reimportar los DXF desde cero.
-- CASCADE: orden_lotes, siembras y lotes_mapa_auditoria referencian a lotes_mapa.
-- Conserva proyectos_mapa y grupos_lotes (bloques).
--
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/mapas_borrar_lotes.sql

\echo 'Lotes antes:'
SELECT count(*) AS total, count(*) FILTER (WHERE activo) AS activos FROM lotes_mapa;

TRUNCATE TABLE lotes_mapa RESTART IDENTITY CASCADE;

\echo 'Lotes después:'
SELECT count(*) AS total FROM lotes_mapa;

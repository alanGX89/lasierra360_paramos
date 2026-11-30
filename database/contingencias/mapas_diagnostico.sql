-- Estado de los lotes del mapa.
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/mapas_diagnostico.sql
\pset pager off

\echo '--- Resumen ---'
SELECT count(*)                                                        AS total,
       count(*) FILTER (WHERE activo)                                  AS activos,
       count(*) FILTER (WHERE NOT activo)                              AS dados_de_baja,
       count(*) FILTER (WHERE activo AND nombre ~ '^[A-Z]{1,3}[0-9]{1,3}[A-Z]{0,2}$') AS con_nombre_de_campo,
       round(sum(area_ha) FILTER (WHERE activo))                       AS ha_activas
FROM lotes_mapa;

\echo '--- Por capa DXF de origen ---'
SELECT coalesce(metadatos->>'capa', '(manual)') AS capa, count(*) AS lotes, round(sum(area_ha)) AS ha
FROM lotes_mapa WHERE activo GROUP BY 1 ORDER BY 2 DESC LIMIT 20;

\echo '--- Nombres repetidos entre activos (no debería haber) ---'
SELECT upper(nombre) AS nombre, count(*) FROM lotes_mapa WHERE activo GROUP BY 1 HAVING count(*) > 1;

\echo '--- Últimas bajas ---'
SELECT a.lote_id, a.nombre, a.accion, u.username, a.en
FROM lotes_mapa_auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id
ORDER BY a.en DESC LIMIT 10;

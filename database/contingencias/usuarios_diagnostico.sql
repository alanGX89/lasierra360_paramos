-- Usuarios del sistema y antigüedad de su contraseña.
-- Si updated_at coincide con created_at, la contraseña sigue siendo la del seed inicial.
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/usuarios_diagnostico.sql
\pset pager off

SELECT id, username, nombre_completo, rol, activo,
       ultimo_acceso::date AS ultimo_acceso,
       created_at::date AS creado,
       updated_at::date AS ultima_modificacion,
       CASE WHEN updated_at - created_at < interval '1 minute' THEN 'POSIBLE CONTRASEÑA POR DEFECTO' END AS alerta
FROM usuarios
ORDER BY activo DESC, rol, username;

\echo '--- Sesiones abiertas ---'
SELECT count(*) AS sesiones_activas, min(expire) AS expira_primera, max(expire) AS expira_ultima
FROM session WHERE expire > NOW();

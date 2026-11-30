-- Cierra TODAS las sesiones: todos los usuarios tienen que volver a iniciar sesión.
-- Útil tras cambiar contraseñas, rotar SESSION_SECRET o ante un acceso sospechoso.
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/usuarios_cerrar_sesiones.sql

SELECT count(*) AS sesiones_cerradas FROM session;
TRUNCATE TABLE session;

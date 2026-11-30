-- Vacía TODOS los datos de negocio. Conserva: usuarios, session, catálogos
-- (categorias_producto, unidades_medida, monedas, campanias), proyectos_mapa.
-- Reinicia los IDs. Irreversible: hacer respaldo antes (ver README).
--
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/db_vaciar_conservar_usuarios.sql

\set ON_ERROR_STOP on
BEGIN;

TRUNCATE TABLE
  -- órdenes de aplicación
  ordenes, orden_lotes, orden_operadores, orden_productos, pdf_generaciones, contadores,
  -- inventario
  productos, inventario_stock, lotes_ingreso, precios_costos_log, movimientos_inventario,
  cargas_inventario, cargas_inventario_items,
  notas_salida, notas_salida_items, devoluciones, devoluciones_items,
  descargos_agroquimicos, descargos_productos,
  -- mapas y trazabilidad
  lotes_mapa, grupos_lotes, lotes_mapa_auditoria, siembras, costos_siembra,
  -- fitosanitario
  evaluaciones_fitosanitarias, hallazgos_fitosanitarios, fotos_fitosanitarias,
  tareas_fitosanitarias, recorridos_fitosanitarios, posiciones_auxiliares,
  -- maquinaria y clima
  tractores, fallas_recurrentes, reportes_tractor, registro_precipitaciones,
  -- cosecha y notificaciones
  ordenes_carga, ordenes_carga_lotes, push_suscripciones, notificaciones,
  -- logs
  sesiones_usuario, sistema_logs
RESTART IDENTITY CASCADE;

COMMIT;

\echo 'Vaciado completo. Usuarios conservados:'
SELECT count(*) AS usuarios FROM usuarios;

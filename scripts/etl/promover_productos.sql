-- ═══════════════════════════════════════════════════════════════════════════════
-- PROMOCIÓN etl → public : CATÁLOGO DE PRODUCTOS
-- Crea en public.productos un registro por producto canónico del inventario de
-- Mayerly (snapshot más reciente), con stock actual. Idempotente: no duplica.
--
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < scripts/etl/promover_productos.sql
-- ═══════════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

WITH ultimo AS (
    SELECT * FROM etl.inventario_snapshot
    WHERE archivo = (SELECT archivo FROM etl.inventario_snapshot ORDER BY fecha_stock DESC NULLS LAST LIMIT 1)
),
canon AS (
    -- Un producto por clave canónica; nombre = la escritura del Excel de inventario
    SELECT DISTINCT ON (etl.canon(producto_key))
           etl.canon(producto_key) AS clave,
           nombre_comercial, ingrediente_activo, concentracion, unidad, formulacion,
           segmento, casa_comercial, origen, stock, envase, fecha_vencimiento, dosis_recomendada
    FROM ultimo
    WHERE nombre_comercial IS NOT NULL
    ORDER BY etl.canon(producto_key), stock DESC NULLS LAST
),
mapeado AS (
    SELECT c.*,
           CASE lower(coalesce(c.segmento, ''))
               WHEN 'herbicida'    THEN 'herbicida'
               WHEN 'insecticida'  THEN 'insecticida'
               WHEN 'acaricida'    THEN 'insecticida'
               WHEN 'fungicida'    THEN 'fungicida'
               WHEN 'fertilizante' THEN 'fertilizante'
               WHEN 'foliar'       THEN 'fertilizante'
               WHEN 'semilla'      THEN 'semilla'
               WHEN 'coadyuvante'  THEN 'coadyuvante'
               WHEN 'adyuvante'    THEN 'coadyuvante'
               ELSE 'otro'
           END AS categoria_nombre,
           CASE WHEN lower(coalesce(c.unidad, '')) IN ('kg', 'kilo', 'kilos') THEN 'kg' ELSE 'L' END AS unidad_codigo
    FROM canon c
)
INSERT INTO productos (codigo, nombre, nombre_comercial, ingrediente_activo, categoria, categoria_id,
                       unidad, unidad_medida_id, capacidad_envase, stock_actual, stock_minimo, precio_unitario,
                       proveedor, casa_comercial, concentracion, formulacion, origen, dosis_recomendada,
                       fecha_vencimiento, activo)
SELECT 'RV-' || left(m.clave, 17),
       m.nombre_comercial, m.nombre_comercial, m.ingrediente_activo,
       m.categoria_nombre::categoria_producto, cp.id,
       m.unidad_codigo::unidad_medida, um.id,
       greatest(coalesce(m.envase, 1), 0.01), greatest(coalesce(m.stock, 0), 0), 0, 0,
       m.casa_comercial, coalesce(m.casa_comercial, 'No especificada'),
       coalesce(m.concentracion, 'No especificada'), coalesce(m.formulacion, 'No especificada'),
       m.origen, m.dosis_recomendada, m.fecha_vencimiento, TRUE
FROM mapeado m
JOIN categorias_producto cp ON cp.nombre = m.categoria_nombre
JOIN unidades_medida um     ON um.codigo = m.unidad_codigo
WHERE NOT EXISTS (
    SELECT 1 FROM productos p WHERE etl.canon(p.nombre) = m.clave
);

INSERT INTO inventario_stock (producto_id, stock_total)
SELECT id, stock_actual FROM productos
ON CONFLICT (producto_id) DO UPDATE SET stock_total = EXCLUDED.stock_total, ultima_actualizacion = NOW();

COMMIT;

\echo '--- Productos en catálogo ---'
SELECT categoria, count(*) FROM productos WHERE activo GROUP BY 1 ORDER BY 2 DESC;
\echo '--- Productos de documentos que aún no matchean el catálogo (agregar alias en etl.producto_alias) ---'
SELECT v.canonico, v.ejemplo, v.origen, v.usos
FROM etl.v_productos_sin_inventario v
WHERE NOT EXISTS (SELECT 1 FROM productos p WHERE etl.canon(p.nombre) = v.canonico)
ORDER BY usos DESC LIMIT 40;

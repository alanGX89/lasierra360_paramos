-- ═══════════════════════════════════════════════════════════════════════════════
-- SEED DE ESTRÉS — LaSierra360
-- Genera datos sintéticos masivos para medir consultas de dashboard.
-- Requiere: usuarios existentes (franklin, ricardo) + catálogos (categorias, unidades, monedas).
-- Uso:
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < scripts/seed_estres.sql
-- ═══════════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
\timing on

BEGIN;

-- 0. Proyecto cartográfico base (el frontend asume id = 1)
INSERT INTO proyectos_mapa (id, nombre, descripcion, archivo_svg)
VALUES (1, 'Finca La Sierra', 'Proyecto base', 'base.svg')
ON CONFLICT (id) DO NOTHING;
SELECT setval('proyectos_mapa_id_seq', GREATEST((SELECT max(id) FROM proyectos_mapa), 1));

-- 1. Bloques (8)
INSERT INTO grupos_lotes (nombre, color, descripcion)
SELECT 'Bloque ' || chr(64 + g), '#' || lpad(to_hex((random() * 16777215)::int), 6, '0'), 'Seed'
FROM generate_series(1, 8) g;

-- 2. Lotes de mapa (300) — cuadrículas alrededor de Santa Cruz
INSERT INTO lotes_mapa (proyecto_id, nombre, coordenadas, color, color_relleno, opacidad, grosor, metadatos, grupo_id)
SELECT 1,
       'L-' || lpad(i::text, 3, '0'),
       jsonb_build_array(
           jsonb_build_array(lon,         lat),
           jsonb_build_array(lon + 0.004, lat),
           jsonb_build_array(lon + 0.004, lat + 0.003),
           jsonb_build_array(lon,         lat + 0.003),
           jsonb_build_array(lon,         lat)),
       '#15803d', '#22c55e', 0.2, 2,
       jsonb_build_object('origen', 'SEED', 'area_ha', round((20 + random() * 80)::numeric, 2)),
       (SELECT id FROM grupos_lotes ORDER BY id OFFSET (i % 8) LIMIT 1)
FROM (SELECT i, -63.30 + (i % 20) * 0.005 AS lon, -17.90 + (i / 20) * 0.004 AS lat
      FROM generate_series(1, 300) i) s;

-- 3. Productos (200)
INSERT INTO productos (codigo, nombre, nombre_comercial, ingrediente_activo, categoria, categoria_id,
                       unidad, unidad_medida_id, capacidad_envase, stock_actual, stock_minimo,
                       precio_unitario, proveedor, casa_comercial)
SELECT 'P' || lpad(i::text, 4, '0'), 'Producto ' || i, 'Comercial ' || i, 'IA-' || (i % 40),
       c.nombre::categoria_producto, c.id,
       u.codigo::unidad_medida, u.id,
       20, round((100 + random() * 2000)::numeric, 2), 50,
       round((5 + random() * 120)::numeric, 2), 'Proveedor ' || (i % 12), 'Casa ' || (i % 12)
FROM generate_series(1, 200) i
JOIN LATERAL (SELECT id, nombre FROM categorias_producto ORDER BY id OFFSET (i % 7) LIMIT 1) c ON true
JOIN LATERAL (SELECT id, codigo FROM unidades_medida WHERE codigo IN ('L', 'kg') ORDER BY id OFFSET (i % 2) LIMIT 1) u ON true;

INSERT INTO inventario_stock (producto_id, stock_total)
SELECT id, stock_actual FROM productos
ON CONFLICT (producto_id) DO NOTHING;

-- 4. Ingresos de inventario con costo (3 por producto = 600 lotes de ingreso)
INSERT INTO lotes_ingreso (producto_id, cantidad_unidades, capacidad_envase, fecha_vencimiento, fecha_ingreso, ingresado_por_user)
SELECT p.id, 10 + (random() * 90)::int, p.capacidad_envase,
       CURRENT_DATE + (180 + random() * 540)::int,
       NOW() - (random() * 700 || ' days')::interval,
       (SELECT id FROM usuarios WHERE rol = 'administrador' LIMIT 1)
FROM productos p, generate_series(1, 3);

INSERT INTO precios_costos_log (lote_ingreso_id, precio_unidad_medida, moneda_id, asignado_por_user)
SELECT li.id, round((p.precio_unitario * (0.85 + random() * 0.3))::numeric, 2),
       (SELECT id FROM monedas WHERE codigo = 'USD'),
       (SELECT id FROM usuarios WHERE rol = 'contador' LIMIT 1)
FROM lotes_ingreso li JOIN productos p ON p.id = li.producto_id;

-- 5. Órdenes de aplicación (5.000, distribuidas en 2 años)
INSERT INTO ordenes (numero_orden, fecha_orden, fecha_ejecucion, campania, tecnico, tecnico_id, cultivo, variedad,
                     autoriza, autoriza_id, numero_operadores, area_total, estado, fecha_aprobacion, created_at)
SELECT 'OA-' || lpad(i::text, 6, '0'), d, d + (1 + random() * 5)::int,
       CASE WHEN extract(month FROM d) BETWEEN 4 AND 9 THEN 'INVIERNO' ELSE 'VERANO' END,
       'Franklin', (SELECT id FROM usuarios WHERE username = 'franklin'),
       (ARRAY['soya', 'maiz', 'sorgo', 'girasol', 'trigo'])[1 + (i % 5)], 'Var-' || (i % 9),
       'Ricardo', (SELECT id FROM usuarios WHERE username = 'ricardo'),
       1 + (i % 3), 0,
       (ARRAY['aprobada', 'aprobada', 'aprobada', 'ejecutada', 'ejecutada', 'pendiente', 'rechazada', 'borrador'])[1 + (i % 8)]::estado_orden,
       CASE WHEN i % 8 < 5 THEN d + interval '1 day' END,
       d
FROM (SELECT i, CURRENT_DATE - (random() * 730)::int AS d FROM generate_series(1, 5000) i) s;

-- 6. Lotes por orden (1–4 cada una ≈ 12.500)
INSERT INTO orden_lotes (orden_id, lote, hectareas, operador_asignado)
SELECT o.id, lm.nombre, round((10 + random() * 60)::numeric, 2), 1
FROM ordenes o
JOIN LATERAL (SELECT nombre FROM lotes_mapa ORDER BY random() LIMIT 1 + (o.id % 4)) lm ON true;

UPDATE ordenes o SET area_total = s.ha
FROM (SELECT orden_id, sum(hectareas) ha FROM orden_lotes GROUP BY orden_id) s
WHERE s.orden_id = o.id;

-- 7. Productos por orden (1–4 cada una ≈ 12.500)
INSERT INTO orden_productos (orden_id, nombre_producto, ingrediente_activo, segmento, dosis, unidad, cantidad_total)
SELECT o.id, p.nombre, p.ingrediente_activo, p.segmento, d.ds, p.unidad, round((d.ds * o.area_total)::numeric, 4)
FROM ordenes o
JOIN LATERAL (SELECT nombre, ingrediente_activo, segmento, unidad FROM productos ORDER BY random() LIMIT 1 + (o.id % 4)) p ON true
CROSS JOIN LATERAL (SELECT round((0.2 + random() * 2.5)::numeric, 4) ds) d;

-- 8. Órdenes de carga / cosecha (2.000)
INSERT INTO ordenes_carga (nro_orden, estado, creado_por, fecha_despacho, cultivo, lotes_cosechados, ha_cosechadas,
                           humedad, peso_neto_campo, silo_destino, cliente, peso_neto_balanza, peso_neto_industria)
SELECT i, CASE WHEN i % 10 = 0 THEN 'borrador' ELSE 'completa' END,
       (SELECT id FROM usuarios WHERE username = 'franklin'),
       CURRENT_DATE - (random() * 730)::int,
       (ARRAY['soya', 'maiz', 'sorgo'])[1 + (i % 3)],
       (SELECT string_agg(nombre, ', ') FROM (SELECT nombre FROM lotes_mapa ORDER BY random() LIMIT 2) x),
       round((20 + random() * 80)::numeric, 2), round((12 + random() * 8)::numeric, 2), pn,
       (ARRAY['Silo Norte', 'Silo Sur', 'Gravetal'])[1 + (i % 3)],
       (ARRAY['ADM', 'Gravetal', 'Cargill'])[1 + (i % 3)],
       round((pn * (0.97 + random() * 0.04))::numeric, 2),
       round((pn * (0.95 + random() * 0.04))::numeric, 2)
FROM (SELECT i, round((15000 + random() * 20000)::numeric, 2) pn FROM generate_series(1, 2000) i) s;

COMMIT;
ANALYZE;

-- ═══════════════════════════════════════════════════════════════════════════════
-- BENCHMARK — consultas típicas de dashboard gerencial
-- ═══════════════════════════════════════════════════════════════════════════════
\echo '--- Filas por tabla ---'
SELECT 'ordenes' t, count(*) FROM ordenes UNION ALL
SELECT 'orden_lotes', count(*) FROM orden_lotes UNION ALL
SELECT 'orden_productos', count(*) FROM orden_productos UNION ALL
SELECT 'ordenes_carga', count(*) FROM ordenes_carga UNION ALL
SELECT 'lotes_mapa', count(*) FROM lotes_mapa UNION ALL
SELECT 'productos', count(*) FROM productos;

\echo '--- Q1: Costo de insumos por orden (JOIN por nombre — lo que hoy permite el esquema) ---'
EXPLAIN (ANALYZE, BUFFERS, SUMMARY)
SELECT o.numero_orden, o.cultivo, o.campania,
       sum(op.cantidad_total * p.precio_unitario) AS costo_usd
FROM ordenes o
JOIN orden_productos op ON op.orden_id = o.id
JOIN productos p ON p.nombre = op.nombre_producto
WHERE o.estado IN ('aprobada', 'ejecutada')
GROUP BY o.id ORDER BY costo_usd DESC LIMIT 20;

\echo '--- Q2: Hectáreas aplicadas por lote y campaña (JOIN por nombre de lote) ---'
EXPLAIN (ANALYZE, BUFFERS, SUMMARY)
SELECT lm.nombre, o.campania, extract(year FROM o.fecha_orden) anio,
       sum(ol.hectareas) ha, count(DISTINCT o.id) aplicaciones
FROM orden_lotes ol
JOIN ordenes o ON o.id = ol.orden_id
JOIN lotes_mapa lm ON lm.nombre = ol.lote
GROUP BY 1, 2, 3 ORDER BY ha DESC LIMIT 20;

\echo '--- Q3: Toneladas cosechadas por cultivo y mes ---'
EXPLAIN (ANALYZE, BUFFERS, SUMMARY)
SELECT cultivo, date_trunc('month', fecha_despacho) mes,
       sum(peso_neto_industria) / 1000 AS tn, sum(ha_cosechadas) ha
FROM ordenes_carga WHERE estado = 'completa'
GROUP BY 1, 2 ORDER BY 2 DESC, 1;

\echo '--- Q4: Margen por cultivo — NOTA: precio de venta NO existe en el esquema, se asume 380 USD/tn ---'
EXPLAIN (ANALYZE, BUFFERS, SUMMARY)
WITH costos AS (
    SELECT o.cultivo, sum(op.cantidad_total * p.precio_unitario) costo
    FROM ordenes o
    JOIN orden_productos op ON op.orden_id = o.id
    JOIN productos p ON p.nombre = op.nombre_producto
    WHERE o.estado = 'ejecutada' GROUP BY 1
), ingresos AS (
    SELECT cultivo, sum(peso_neto_industria) / 1000 * 380 ingreso
    FROM ordenes_carga WHERE estado = 'completa' GROUP BY 1
)
SELECT i.cultivo, i.ingreso, c.costo, i.ingreso - coalesce(c.costo, 0) margen
FROM ingresos i LEFT JOIN costos c USING (cultivo);

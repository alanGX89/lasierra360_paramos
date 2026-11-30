-- ═══════════════════════════════════════════════════════════════════════════════
-- 018 — TRAZABILIDAD: campañas, siembras, FKs reales y vistas de margen
-- Aditiva e idempotente. No borra ni renombra columnas existentes.
--
-- Motivación (hallazgos del ETL Rio_Verde_2026):
--   * orden_lotes.lote y orden_productos.nombre_producto eran texto libre → 17
--     productos escritos de 2 a 4 formas distintas, lotes imposibles de agrupar.
--   * La campaña vivía en la fecha del documento → un insumo que sale en abril
--     (verano) y se aplica en mayo (invierno) se partía en dos.
--   * ordenes_carga no tenía precio de venta → ingresos no modelados.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ── 1. Campañas ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS campanias (
    id            SERIAL PRIMARY KEY,
    codigo        VARCHAR(20) UNIQUE NOT NULL,          -- 'VER-25/26', 'INV-26'
    nombre        VARCHAR(60) NOT NULL,                 -- 'Verano 2025-26'
    tipo          VARCHAR(10) NOT NULL CHECK (tipo IN ('VERANO', 'INVIERNO')),
    anio          SMALLINT NOT NULL,                    -- año de cosecha
    fecha_inicio  DATE,
    fecha_fin     DATE,
    activa        BOOLEAN DEFAULT TRUE,
    created_at    TIMESTAMPTZ DEFAULT NOW()
);
INSERT INTO campanias (codigo, nombre, tipo, anio, fecha_inicio, fecha_fin, activa) VALUES
    ('INV-25',    'Invierno 2025',  'INVIERNO', 2025, '2025-04-01', '2025-10-31', FALSE),
    ('VER-25/26', 'Verano 2025-26', 'VERANO',   2026, '2025-11-01', '2026-04-20', FALSE),
    ('INV-26',    'Invierno 2026',  'INVIERNO', 2026, '2026-04-21', '2026-10-31', TRUE)
ON CONFLICT (codigo) DO NOTHING;

-- ── 2. Lotes: área explícita y baja lógica ─────────────────────────────────
ALTER TABLE lotes_mapa
    ADD COLUMN IF NOT EXISTS area_ha   NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS activo    BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS baja_por  INTEGER REFERENCES usuarios(id),
    ADD COLUMN IF NOT EXISTS baja_en   TIMESTAMPTZ;
UPDATE lotes_mapa
   SET area_ha = (metadatos->>'area_ha')::numeric
 WHERE area_ha IS NULL AND metadatos ? 'area_ha' AND (metadatos->>'area_ha') ~ '^[0-9.]+$';
CREATE INDEX IF NOT EXISTS idx_lotes_mapa_activo ON lotes_mapa (proyecto_id) WHERE activo;
-- El nombre del lote identifica al lote en campo ("A11N", "B17"); debe ser único entre activos
CREATE UNIQUE INDEX IF NOT EXISTS uq_lotes_mapa_nombre_activo ON lotes_mapa (upper(nombre)) WHERE activo;

-- ── 3. Siembras: el eje de toda la trazabilidad ────────────────────────────
-- Un lote sembrado con un cultivo en una campaña. Todo (aplicaciones, tareas,
-- cosecha, costos, ingresos) cuelga de aquí.
CREATE TABLE IF NOT EXISTS siembras (
    id             SERIAL PRIMARY KEY,
    lote_id        INTEGER NOT NULL REFERENCES lotes_mapa(id),
    campania_id    INTEGER NOT NULL REFERENCES campanias(id),
    cultivo        VARCHAR(50) NOT NULL,
    variedad       VARCHAR(100),
    fecha_siembra  DATE,
    area_ha        NUMERIC(10,2),                        -- puede diferir del lote (siembra parcial)
    densidad       VARCHAR(50),
    estado         VARCHAR(20) NOT NULL DEFAULT 'sembrado'
                   CHECK (estado IN ('planificado', 'sembrado', 'cosechado', 'perdido')),
    fecha_cosecha  DATE,
    rendimiento_tn NUMERIC(12,3),
    observaciones  TEXT,
    creado_por     INTEGER REFERENCES usuarios(id),
    created_at     TIMESTAMPTZ DEFAULT NOW(),
    updated_at     TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (lote_id, campania_id, cultivo)
);
CREATE INDEX IF NOT EXISTS idx_siembras_campania ON siembras (campania_id);
CREATE INDEX IF NOT EXISTS idx_siembras_lote     ON siembras (lote_id);

-- ── 4. Órdenes de aplicación: FK a campaña ─────────────────────────────────
ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS campania_id INTEGER REFERENCES campanias(id);
CREATE INDEX IF NOT EXISTS idx_ordenes_campania_id ON ordenes (campania_id);

-- ── 5. Lotes de la orden: FK real al lote y a la siembra ───────────────────
-- Se conserva `lote` (texto) por compatibilidad; lote_id es la referencia válida.
ALTER TABLE orden_lotes
    ADD COLUMN IF NOT EXISTS lote_id    INTEGER REFERENCES lotes_mapa(id),
    ADD COLUMN IF NOT EXISTS siembra_id INTEGER REFERENCES siembras(id);
CREATE INDEX IF NOT EXISTS idx_orden_lotes_lote    ON orden_lotes (lote_id);
CREATE INDEX IF NOT EXISTS idx_orden_lotes_siembra ON orden_lotes (siembra_id);
-- Rellenar lote_id por nombre donde coincida (una sola vez; futuras filas deben traerlo)
UPDATE orden_lotes ol SET lote_id = lm.id
  FROM lotes_mapa lm
 WHERE ol.lote_id IS NULL AND lm.activo AND upper(lm.nombre) = upper(trim(ol.lote));

-- ── 6. Productos de la orden: FK al catálogo + costo al momento de aplicar ─
ALTER TABLE orden_productos
    ADD COLUMN IF NOT EXISTS producto_id     INTEGER REFERENCES productos(id),
    ADD COLUMN IF NOT EXISTS costo_unitario  NUMERIC(12,4),   -- snapshot del costo por unidad al aplicar
    ADD COLUMN IF NOT EXISTS moneda_id       INTEGER REFERENCES monedas(id);
CREATE INDEX IF NOT EXISTS idx_orden_productos_producto ON orden_productos (producto_id);
UPDATE orden_productos op SET producto_id = p.id
  FROM productos p
 WHERE op.producto_id IS NULL AND p.activo
   AND upper(trim(p.nombre)) = upper(trim(op.nombre_producto));

-- ── 7. Cosecha: a qué siembra pertenece y a cuánto se vendió ───────────────
ALTER TABLE ordenes_carga
    ADD COLUMN IF NOT EXISTS siembra_id       INTEGER REFERENCES siembras(id),
    ADD COLUMN IF NOT EXISTS campania_id      INTEGER REFERENCES campanias(id),
    ADD COLUMN IF NOT EXISTS precio_venta_tn  NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS moneda_id        INTEGER REFERENCES monedas(id),
    ADD COLUMN IF NOT EXISTS flete_total      NUMERIC(12,2);
CREATE INDEX IF NOT EXISTS idx_ordenes_carga_siembra ON ordenes_carga (siembra_id);

-- Detalle lote↔carga: una carga puede llevar cosecha de varios lotes
CREATE TABLE IF NOT EXISTS ordenes_carga_lotes (
    id              SERIAL PRIMARY KEY,
    orden_carga_id  INTEGER NOT NULL REFERENCES ordenes_carga(id) ON DELETE CASCADE,
    siembra_id      INTEGER NOT NULL REFERENCES siembras(id),
    ha_cosechadas   NUMERIC(8,2),
    peso_neto_kg    NUMERIC(12,2)
);
CREATE INDEX IF NOT EXISTS idx_oc_lotes_siembra ON ordenes_carga_lotes (siembra_id);

-- ── 8. Costos que no son insumos (maquinaria, mano de obra, servicios) ─────
CREATE TABLE IF NOT EXISTS costos_siembra (
    id            SERIAL PRIMARY KEY,
    siembra_id    INTEGER NOT NULL REFERENCES siembras(id) ON DELETE CASCADE,
    fecha         DATE NOT NULL,
    tipo          VARCHAR(30) NOT NULL CHECK (tipo IN ('maquinaria', 'mano_obra', 'servicio', 'flete', 'otro')),
    descripcion   VARCHAR(200),
    proveedor     VARCHAR(150),
    ha            NUMERIC(10,2),
    monto         NUMERIC(12,2) NOT NULL,
    moneda_id     INTEGER REFERENCES monedas(id),
    orden_id      INTEGER REFERENCES ordenes(id),
    creado_por    INTEGER REFERENCES usuarios(id),
    created_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_costos_siembra ON costos_siembra (siembra_id, tipo);

-- ── 9. Auditoría de borrados de lotes ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS lotes_mapa_auditoria (
    id          SERIAL PRIMARY KEY,
    lote_id     INTEGER NOT NULL,
    nombre      VARCHAR(50),
    accion      VARCHAR(20) NOT NULL,          -- 'baja' | 'restaurar'
    usuario_id  INTEGER REFERENCES usuarios(id),
    en          TIMESTAMPTZ DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════════════════
-- VISTAS DE MARGEN (base del dashboard gerencial)
-- ═══════════════════════════════════════════════════════════════════════════════
DROP VIEW IF EXISTS v_margen_por_siembra;
DROP VIEW IF EXISTS v_costo_insumos_por_siembra;
DROP VIEW IF EXISTS v_costo_otros_por_siembra;
DROP VIEW IF EXISTS v_ingreso_por_siembra;

-- Insumos: cantidad aplicada × costo al momento (fallback: precio actual del producto)
CREATE VIEW v_costo_insumos_por_siembra AS
SELECT ol.siembra_id,
       count(DISTINCT o.id)                                                   AS aplicaciones,
       sum(op.cantidad_total * coalesce(op.costo_unitario, p.precio_unitario, 0)
           * ol.hectareas / nullif(o.area_total, 0))                           AS costo_insumos
FROM ordenes o
JOIN orden_lotes ol       ON ol.orden_id = o.id AND ol.siembra_id IS NOT NULL
JOIN orden_productos op   ON op.orden_id = o.id
LEFT JOIN productos p     ON p.id = op.producto_id
WHERE o.estado IN ('aprobada', 'ejecutada')
GROUP BY ol.siembra_id;

CREATE VIEW v_costo_otros_por_siembra AS
SELECT siembra_id,
       sum(monto) FILTER (WHERE tipo = 'maquinaria') AS costo_maquinaria,
       sum(monto) FILTER (WHERE tipo = 'mano_obra')  AS costo_mano_obra,
       sum(monto) FILTER (WHERE tipo IN ('servicio', 'flete', 'otro')) AS costo_otros,
       sum(monto)                                    AS costo_no_insumos
FROM costos_siembra GROUP BY siembra_id;

CREATE VIEW v_ingreso_por_siembra AS
SELECT ocl.siembra_id,
       sum(ocl.peso_neto_kg) / 1000                                    AS toneladas,
       sum(ocl.peso_neto_kg / 1000 * coalesce(oc.precio_venta_tn, 0))  AS ingreso_bruto,
       count(DISTINCT oc.id)                                            AS cargas
FROM ordenes_carga_lotes ocl
JOIN ordenes_carga oc ON oc.id = ocl.orden_carga_id AND oc.estado = 'completa'
GROUP BY ocl.siembra_id;

CREATE VIEW v_margen_por_siembra AS
SELECT s.id AS siembra_id, c.codigo AS campania, c.nombre AS campania_nombre,
       lm.nombre AS lote, g.nombre AS bloque, s.cultivo, s.variedad,
       coalesce(s.area_ha, lm.area_ha) AS area_ha,
       coalesce(i.toneladas, 0)                                  AS toneladas,
       CASE WHEN coalesce(s.area_ha, lm.area_ha, 0) > 0
            THEN coalesce(i.toneladas, 0) / coalesce(s.area_ha, lm.area_ha) END AS rendimiento_tn_ha,
       coalesce(i.ingreso_bruto, 0)                              AS ingreso,
       coalesce(ci.costo_insumos, 0)                             AS costo_insumos,
       coalesce(co.costo_no_insumos, 0)                          AS costo_otros,
       coalesce(ci.costo_insumos, 0) + coalesce(co.costo_no_insumos, 0) AS costo_total,
       coalesce(i.ingreso_bruto, 0) - coalesce(ci.costo_insumos, 0) - coalesce(co.costo_no_insumos, 0) AS margen,
       CASE WHEN coalesce(s.area_ha, lm.area_ha, 0) > 0
            THEN (coalesce(i.ingreso_bruto, 0) - coalesce(ci.costo_insumos, 0) - coalesce(co.costo_no_insumos, 0))
                 / coalesce(s.area_ha, lm.area_ha) END              AS margen_por_ha,
       s.estado
FROM siembras s
JOIN campanias c   ON c.id = s.campania_id
JOIN lotes_mapa lm ON lm.id = s.lote_id
LEFT JOIN grupos_lotes g ON g.id = lm.grupo_id
LEFT JOIN v_costo_insumos_por_siembra ci ON ci.siembra_id = s.id
LEFT JOIN v_costo_otros_por_siembra   co ON co.siembra_id = s.id
LEFT JOIN v_ingreso_por_siembra       i  ON i.siembra_id  = s.id;

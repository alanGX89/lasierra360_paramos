-- ═══════════════════════════════════════════════════════════════════════════════
-- 017 — ESQUEMA ETL (staging) para volcar los Excel de Rio_Verde_2026
-- Todo vive en el esquema `etl`. Se puede recargar libremente y borrar al final:
--   DROP SCHEMA etl CASCADE;
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE SCHEMA IF NOT EXISTS etl;

-- Cada archivo Excel tal cual llegó (auditoría del origen)
CREATE TABLE IF NOT EXISTS etl.raw_documentos (
    id          SERIAL PRIMARY KEY,
    archivo     TEXT UNIQUE NOT NULL,          -- ruta relativa a Rio_Verde_2026
    carpeta     TEXT NOT NULL,
    tipo        TEXT NOT NULL,                 -- OA | NS | DEV | DES | INV | MAQ | DESCONOCIDO
    hojas       JSONB NOT NULL,                -- { "nombre_hoja": [[fila],[fila]...] }
    modificado  TIMESTAMPTZ,
    cargado_en  TIMESTAMPTZ DEFAULT NOW()
);

-- Problemas detectados al parsear (no detienen la carga)
CREATE TABLE IF NOT EXISTS etl.errores (
    id       SERIAL PRIMARY KEY,
    archivo  TEXT,
    tipo     TEXT,
    campo    TEXT,
    valor    TEXT,
    mensaje  TEXT
);

-- ── Órdenes de aplicación (OA-INV-26-091) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS etl.ordenes (
    id             SERIAL PRIMARY KEY,
    archivo        TEXT UNIQUE NOT NULL,
    codigo         TEXT,
    numero         INTEGER,
    campania_codigo TEXT,                     -- INV-26 | VER-25/26 (numeración independiente por campaña)
    fecha          DATE,
    fecha_texto    TEXT,
    hora           TIME,
    propiedad      TEXT,
    campania       TEXT,
    tiempo_humedad TEXT,
    tecnico        TEXT,
    lotes_texto    TEXT,
    cultivo        TEXT,
    variedad       TEXT,
    boquilla       TEXT,
    caudal         TEXT,
    maquina        TEXT,
    autoriza       TEXT,
    ejecuta        TEXT,
    recepciona     TEXT,
    operador       TEXT,
    observaciones  TEXT
);
CREATE TABLE IF NOT EXISTS etl.orden_productos (
    id            SERIAL PRIMARY KEY,
    orden_archivo TEXT NOT NULL REFERENCES etl.ordenes(archivo) ON DELETE CASCADE,
    item          SMALLINT,
    producto      TEXT,
    producto_key  TEXT,
    area_ha       NUMERIC(10,2),
    dosis         NUMERIC(12,6),
    volumen       NUMERIC(12,4)
);
CREATE TABLE IF NOT EXISTS etl.orden_lotes (
    orden_archivo TEXT NOT NULL REFERENCES etl.ordenes(archivo) ON DELETE CASCADE,
    codigo        TEXT NOT NULL,
    confianza     TEXT DEFAULT 'alta'          -- alta | rango_expandido | dudoso
);

-- ── Notas de salida (SP-INV-26-81) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS etl.notas_salida (
    id          SERIAL PRIMARY KEY,
    archivo     TEXT UNIQUE NOT NULL,
    codigo      TEXT,
    numero      INTEGER,
    campania_codigo TEXT,
    fecha       DATE,
    fecha_texto TEXT,
    hora        TIME,
    propiedad   TEXT,
    observacion TEXT
);
CREATE TABLE IF NOT EXISTS etl.notas_salida_items (
    id           SERIAL PRIMARY KEY,
    nota_archivo TEXT NOT NULL REFERENCES etl.notas_salida(archivo) ON DELETE CASCADE,
    item         SMALLINT,
    producto     TEXT,
    producto_key TEXT,
    volumen      NUMERIC(12,4)
);

-- ── Devoluciones (DEV-INV26-066) ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS etl.devoluciones (
    id          SERIAL PRIMARY KEY,
    archivo     TEXT UNIQUE NOT NULL,
    codigo      TEXT,
    numero      INTEGER,
    campania_codigo TEXT,
    fecha       DATE,
    fecha_texto TEXT,
    hora        TIME,
    propiedad   TEXT,
    observacion TEXT
);
CREATE TABLE IF NOT EXISTS etl.devoluciones_items (
    id                 SERIAL PRIMARY KEY,
    devolucion_archivo TEXT NOT NULL REFERENCES etl.devoluciones(archivo) ON DELETE CASCADE,
    item               SMALLINT,
    producto           TEXT,
    producto_key       TEXT,
    volumen            NUMERIC(12,4)
);

-- ── Descargos (DES-INV-/26-77) ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS etl.descargos (
    id             SERIAL PRIMARY KEY,
    archivo        TEXT UNIQUE NOT NULL,
    codigo         TEXT,
    numero         INTEGER,
    campania_codigo TEXT,                     -- INV-26 | VER-25/26 (numeración independiente por campaña)
    fecha          DATE,
    fecha_texto    TEXT,
    hora           TIME,
    propiedad      TEXT,
    campania       TEXT,
    tiempo_humedad TEXT,
    tecnico        TEXT,
    lotes_texto    TEXT,
    cultivo        TEXT,
    variedad       TEXT,
    boquilla       TEXT,
    caudal         TEXT,
    maquina        TEXT,
    observacion    TEXT
);
CREATE TABLE IF NOT EXISTS etl.descargos_productos (
    id               SERIAL PRIMARY KEY,
    descargo_archivo TEXT NOT NULL REFERENCES etl.descargos(archivo) ON DELETE CASCADE,
    item             SMALLINT,
    producto         TEXT,
    producto_key     TEXT,
    area_ha          NUMERIC(10,2),
    dosis            NUMERIC(12,6),
    volumen          NUMERIC(12,4)
);
CREATE TABLE IF NOT EXISTS etl.descargo_lotes (
    descargo_archivo TEXT NOT NULL REFERENCES etl.descargos(archivo) ON DELETE CASCADE,
    codigo           TEXT NOT NULL,
    confianza        TEXT DEFAULT 'alta'
);

-- ── Inventario (hoja INVENTARIO de INV26 / INV2026) ────────────────────────
CREATE TABLE IF NOT EXISTS etl.inventario_snapshot (
    id                  SERIAL PRIMARY KEY,
    archivo             TEXT NOT NULL,
    fecha_stock         DATE,
    nombre_comercial    TEXT,
    producto_key        TEXT,
    ingrediente_activo  TEXT,
    concentracion       TEXT,
    unidad              TEXT,
    formulacion         TEXT,
    segmento            TEXT,
    casa_comercial      TEXT,
    origen              TEXT,
    entrada             NUMERIC(12,4),
    salida              NUMERIC(12,4),
    devoluciones        NUMERIC(12,4),
    stock               NUMERIC(12,4),
    envase              NUMERIC(10,2),
    cantidad_envase     NUMERIC(10,2),
    fecha_vencimiento   DATE,
    vencimiento_texto   TEXT,
    dosis_recomendada   TEXT,
    area                NUMERIC(12,4)
);

-- Hoja NOTAS: tres bloques de columnas → bloque 1 = entradas, 2 = salidas (nº nota), 3 = devoluciones
CREATE TABLE IF NOT EXISTS etl.inventario_notas (
    id           SERIAL PRIMARY KEY,
    archivo      TEXT NOT NULL,
    bloque       SMALLINT NOT NULL,
    fecha        DATE,
    fecha_texto  TEXT,
    nota         TEXT,
    empresa      TEXT,
    articulo     TEXT,
    producto_key TEXT,
    cantidad     NUMERIC(12,4)
);

-- ── Servicios de maquinaria (SERVICIO DE FUMIGACION r.v.xlsx y similares) ──
CREATE TABLE IF NOT EXISTS etl.servicios_maquinaria (
    id          SERIAL PRIMARY KEY,
    archivo     TEXT NOT NULL,
    hoja        TEXT,
    titulo      TEXT,                          -- "SERVICIO AGROPTIMA ... CAMP INV-26"
    campania    TEXT,                          -- extraída del título
    fecha       DATE,
    fecha_texto TEXT,
    operador    TEXT,
    maquina     TEXT,
    actividad   TEXT,
    lotes_texto TEXT,
    superficie  NUMERIC(12,2),
    descargo_ref TEXT
);
CREATE TABLE IF NOT EXISTS etl.servicio_lotes (
    servicio_id INTEGER NOT NULL REFERENCES etl.servicios_maquinaria(id) ON DELETE CASCADE,
    codigo      TEXT NOT NULL,
    confianza   TEXT DEFAULT 'alta'
);

-- ── Índices útiles para validación ─────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_etl_op_key  ON etl.orden_productos(producto_key);
CREATE INDEX IF NOT EXISTS idx_etl_nsi_key ON etl.notas_salida_items(producto_key);
CREATE INDEX IF NOT EXISTS idx_etl_dvi_key ON etl.devoluciones_items(producto_key);
CREATE INDEX IF NOT EXISTS idx_etl_dpi_key ON etl.descargos_productos(producto_key);
CREATE INDEX IF NOT EXISTS idx_etl_inv_key ON etl.inventario_snapshot(producto_key);

-- ═══════════════════════════════════════════════════════════════════════════════
-- NORMALIZACIÓN DE NOMBRES DE PRODUCTO
-- Mayerly (notas de salida) y Franklin (descargos) escriben el mismo producto
-- distinto: "YESO" / "YESO AGRICOLA", "POTACIO KLC" / "POTASIO KCL",
-- "SEMILLA SW4864" / "SEMILLA SW 4864". etl.canon() unifica; producto_alias
-- permite correcciones manuales (variante → canónico).
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS etl.producto_alias (
    variante  TEXT PRIMARY KEY,   -- producto_key tal como aparece en los documentos
    canonico  TEXT NOT NULL,      -- producto_key al que se mapea
    nota      TEXT
);
INSERT INTO etl.producto_alias (variante, canonico, nota) VALUES
    ('YESO AGRICOLA',     'YESO',          'mismo insumo'),
    ('AZOSPIRILM',        'AZOSPIRILUM',   'typo'),
    ('MICROESSENTINLS',   'MICROESSENTIALS', 'typo'),
    ('SEMILLAS SW 4795',  'SW 4795',       'semilla'),
    ('SEMILLA SYNGENTA',  'SYNGENTA',      'semilla'),
    ('CITRO DE 5 LT',     'CITRO',         'envase en el nombre (Excel)'),
    ('CITRO DE 1 LT',     'CITRO',         'envase en el nombre (Excel)'),
    ('SMAR FOIL',         'SMARTFOIL',     'typo'),
    ('SMARFOIL',          'SMARTFOIL',     'typo')
ON CONFLICT (variante) DO NOTHING;

-- Clave canónica: alias manual → reglas de ortografía → sin espacios ni signos
CREATE OR REPLACE FUNCTION etl.canon(k TEXT) RETURNS TEXT LANGUAGE sql STABLE AS $f$
    SELECT regexp_replace(
             regexp_replace(
               replace(replace(upper(coalesce((SELECT a.canonico FROM etl.producto_alias a WHERE a.variante = k), k)),
                       'POTACIO', 'POTASIO'), 'KLC', 'KCL'),
               '^SEMILLAS?\s*', ''),
             '[^A-Z0-9%]', '', 'g')
$f$;

-- Grupos de variantes que caen en la misma clave canónica (para revisar con Mayerly)
DROP VIEW IF EXISTS etl.v_variantes_producto;
CREATE VIEW etl.v_variantes_producto AS
SELECT etl.canon(producto_key) AS canonico,
       count(DISTINCT producto_key) AS variantes,
       string_agg(DISTINCT producto_key, ' | ' ORDER BY producto_key) AS escrituras,
       sum(n) AS menciones
FROM (
    SELECT producto_key, count(*) n FROM etl.notas_salida_items   GROUP BY 1 UNION ALL
    SELECT producto_key, count(*)   FROM etl.devoluciones_items   GROUP BY 1 UNION ALL
    SELECT producto_key, count(*)   FROM etl.descargos_productos  GROUP BY 1 UNION ALL
    SELECT producto_key, count(*)   FROM etl.orden_productos      GROUP BY 1 UNION ALL
    SELECT producto_key, count(*)   FROM etl.inventario_snapshot  GROUP BY 1
) t
GROUP BY 1 HAVING count(DISTINCT producto_key) > 1
ORDER BY variantes DESC, menciones DESC;

-- ═══════════════════════════════════════════════════════════════════════════════
-- VISTAS DE VALIDACIÓN  (DROP previo: CREATE OR REPLACE no admite cambiar columnas)
-- ═══════════════════════════════════════════════════════════════════════════════
DROP VIEW IF EXISTS etl.v_stock_conciliacion;
DROP VIEW IF EXISTS etl.v_productos_sin_inventario;
DROP VIEW IF EXISTS etl.v_codigos_duplicados;
DROP VIEW IF EXISTS etl.v_numeracion_huecos;
DROP VIEW IF EXISTS etl.v_resumen;
DROP VIEW IF EXISTS etl.v_lotes_no_mapeados;
DROP VIEW IF EXISTS etl.v_consumo_por_campania;

-- Stock recalculado desde documentos vs stock declarado en cada Excel.
-- El Excel de Mayerly es un kardex mensual: el bloque "entradas" de la hoja NOTAS
-- es el recuento físico (todas las filas con la misma fecha, sin nº de nota) y
-- "Salida" solo acumula desde ese día. Por eso la conciliación se hace por
-- VENTANA: desde la fecha del recuento hasta la fecha de stock de ese archivo.
CREATE OR REPLACE VIEW etl.v_stock_conciliacion AS
WITH ventana AS (
    SELECT s.archivo,
           (SELECT min(fecha) FROM etl.inventario_notas n WHERE n.archivo = s.archivo AND n.bloque = 1) AS desde,
           max(s.fecha_stock) AS hasta
    FROM etl.inventario_snapshot s GROUP BY s.archivo
),
salidas AS (
    SELECT v.archivo, etl.canon(i.producto_key) canon, sum(i.volumen) vol
    FROM ventana v
    JOIN etl.notas_salida n ON n.fecha BETWEEN v.desde AND v.hasta
    JOIN etl.notas_salida_items i ON i.nota_archivo = n.archivo
    GROUP BY 1, 2
),
devs AS (
    SELECT v.archivo, etl.canon(i.producto_key) canon, sum(i.volumen) vol
    FROM ventana v
    JOIN etl.devoluciones d ON d.fecha BETWEEN v.desde AND v.hasta
    JOIN etl.devoluciones_items i ON i.devolucion_archivo = d.archivo
    GROUP BY 1, 2
)
SELECT u.archivo, v.desde AS recuento, v.hasta AS fecha_stock,
       u.nombre_comercial, etl.canon(u.producto_key) AS canonico,
       u.entrada AS recuento_excel,
       u.salida AS salida_excel, coalesce(s.vol, 0) AS salida_docs,
       u.devoluciones AS dev_excel, coalesce(d.vol, 0) AS dev_docs,
       u.stock AS stock_excel,
       u.entrada - coalesce(s.vol, 0) + coalesce(d.vol, 0) AS stock_recalculado,
       u.stock - (u.entrada - coalesce(s.vol, 0) + coalesce(d.vol, 0)) AS diferencia
FROM etl.inventario_snapshot u
JOIN ventana v ON v.archivo = u.archivo
LEFT JOIN salidas s ON s.archivo = u.archivo AND s.canon = etl.canon(u.producto_key)
LEFT JOIN devs    d ON d.archivo = u.archivo AND d.canon = etl.canon(u.producto_key);

-- Consumo total por producto y campaña según documentos (independiente del Excel)
CREATE OR REPLACE VIEW etl.v_consumo_por_campania AS
SELECT campania_codigo, etl.canon(producto_key) AS canonico,
       string_agg(DISTINCT producto, ' | ') AS escrituras,
       sum(CASE WHEN tipo = 'NS'  THEN volumen ELSE 0 END) AS salidas_bodega,
       sum(CASE WHEN tipo = 'DEV' THEN volumen ELSE 0 END) AS devoluciones,
       sum(CASE WHEN tipo = 'DES' THEN volumen ELSE 0 END) AS aplicado_campo,
       sum(CASE WHEN tipo = 'NS'  THEN volumen ELSE 0 END)
     - sum(CASE WHEN tipo = 'DEV' THEN volumen ELSE 0 END)
     - sum(CASE WHEN tipo = 'DES' THEN volumen ELSE 0 END) AS sin_descargar
FROM (
    SELECT 'NS' tipo, n.campania_codigo, i.producto_key, i.producto, i.volumen
    FROM etl.notas_salida_items i JOIN etl.notas_salida n ON n.archivo = i.nota_archivo
    UNION ALL
    SELECT 'DEV', d.campania_codigo, i.producto_key, i.producto, i.volumen
    FROM etl.devoluciones_items i JOIN etl.devoluciones d ON d.archivo = i.devolucion_archivo
    UNION ALL
    SELECT 'DES', x.campania_codigo, i.producto_key, i.producto, i.volumen
    FROM etl.descargos_productos i JOIN etl.descargos x ON x.archivo = i.descargo_archivo
) t
GROUP BY 1, 2 ORDER BY 1, abs(sum(CASE WHEN tipo = 'NS' THEN volumen ELSE 0 END)) DESC;

-- Productos usados en documentos que no existen en el inventario (comparación canónica)
CREATE OR REPLACE VIEW etl.v_productos_sin_inventario AS
WITH inv AS (SELECT DISTINCT etl.canon(producto_key) c FROM etl.inventario_snapshot)
SELECT etl.canon(producto_key) canonico, min(producto) ejemplo, 'OA' origen, count(*) usos FROM etl.orden_productos
WHERE etl.canon(producto_key) NOT IN (SELECT c FROM inv) GROUP BY 1
UNION ALL
SELECT etl.canon(producto_key), min(producto), 'NS', count(*) FROM etl.notas_salida_items
WHERE etl.canon(producto_key) NOT IN (SELECT c FROM inv) GROUP BY 1
UNION ALL
SELECT etl.canon(producto_key), min(producto), 'DEV', count(*) FROM etl.devoluciones_items
WHERE etl.canon(producto_key) NOT IN (SELECT c FROM inv) GROUP BY 1
UNION ALL
SELECT etl.canon(producto_key), min(producto), 'DES', count(*) FROM etl.descargos_productos
WHERE etl.canon(producto_key) NOT IN (SELECT c FROM inv) GROUP BY 1;

-- Códigos de documento duplicados (mismo código en dos archivos)
CREATE OR REPLACE VIEW etl.v_codigos_duplicados AS
SELECT 'OA' tipo, codigo, count(*) n, string_agg(archivo, ' | ') archivos FROM etl.ordenes      WHERE codigo IS NOT NULL GROUP BY codigo HAVING count(*) > 1
UNION ALL
SELECT 'NS', codigo, count(*), string_agg(archivo, ' | ') FROM etl.notas_salida WHERE codigo IS NOT NULL GROUP BY codigo HAVING count(*) > 1
UNION ALL
SELECT 'DEV', codigo, count(*), string_agg(archivo, ' | ') FROM etl.devoluciones WHERE codigo IS NOT NULL GROUP BY codigo HAVING count(*) > 1
UNION ALL
SELECT 'DES', codigo, count(*), string_agg(archivo, ' | ') FROM etl.descargos    WHERE codigo IS NOT NULL GROUP BY codigo HAVING count(*) > 1;

-- Huecos en la numeración correlativa, por tipo y campaña
CREATE OR REPLACE VIEW etl.v_numeracion_huecos AS
WITH d AS (
    SELECT 'OA'  tipo, campania_codigo, numero FROM etl.ordenes      UNION ALL
    SELECT 'NS',       campania_codigo, numero FROM etl.notas_salida UNION ALL
    SELECT 'DEV',      campania_codigo, numero FROM etl.devoluciones UNION ALL
    SELECT 'DES',      campania_codigo, numero FROM etl.descargos
), r AS (
    SELECT tipo, campania_codigo, min(numero) mn, max(numero) mx
    FROM d WHERE numero IS NOT NULL GROUP BY 1, 2
)
SELECT r.tipo, r.campania_codigo, g AS numero_faltante
FROM r, generate_series(r.mn, r.mx) g
WHERE NOT EXISTS (
    SELECT 1 FROM d
    WHERE d.tipo = r.tipo AND d.campania_codigo IS NOT DISTINCT FROM r.campania_codigo AND d.numero = g
)
ORDER BY 1, 2, 3;

-- Documentos por tipo y campaña (resumen rápido)
CREATE OR REPLACE VIEW etl.v_resumen AS
SELECT 'OA'  tipo, campania_codigo, count(*) docs, min(fecha) desde, max(fecha) hasta, min(numero) num_min, max(numero) num_max FROM etl.ordenes      GROUP BY 1, 2 UNION ALL
SELECT 'NS',       campania_codigo, count(*), min(fecha), max(fecha), min(numero), max(numero) FROM etl.notas_salida GROUP BY 1, 2 UNION ALL
SELECT 'DEV',      campania_codigo, count(*), min(fecha), max(fecha), min(numero), max(numero) FROM etl.devoluciones GROUP BY 1, 2 UNION ALL
SELECT 'DES',      campania_codigo, count(*), min(fecha), max(fecha), min(numero), max(numero) FROM etl.descargos    GROUP BY 1, 2
ORDER BY 1, 2;

-- Lotes referenciados que no existen en public.lotes_mapa (tras importar los DXF)
CREATE OR REPLACE VIEW etl.v_lotes_no_mapeados AS
SELECT codigo, count(*) referencias FROM (
    SELECT codigo FROM etl.orden_lotes
    UNION ALL SELECT codigo FROM etl.descargo_lotes
    UNION ALL SELECT codigo FROM etl.servicio_lotes
) x
WHERE upper(codigo) NOT IN (SELECT upper(nombre) FROM public.lotes_mapa)
GROUP BY codigo ORDER BY referencias DESC;

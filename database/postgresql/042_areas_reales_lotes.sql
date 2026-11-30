-- 042 — Superficies oficiales de los lotes, según los planos BLOQUE A/B/C/E/Z
-- emitidos el 04-11-2026 en areas_reales/*.pdf.
-- Se toman las filas individuales de lote (superficie cultivable), no las áreas
-- globales de monte, ríos, canales, caminos ni campamento que también figuran
-- en los planos. A3N y A3C aparecen en dos filas de variedades; se suman por
-- lote para que el mapa conserve un solo registro por nombre.
--
-- Actualiza únicamente lotes activos ya existentes. Cuando un lote del plano
-- está dividido en varios registros cartográficos (p. ej. A1N 1 / A1N 2),
-- reparte el área oficial proporcionalmente a su área previa y conserva la
-- proporción original en metadatos.area_ha_base para que sea idempotente.
-- No toca geometrías, relaciones, siembras, órdenes, descargos ni historial.

WITH areas_reales (nombre, area_ha, fuente) AS (
    VALUES
        -- Bloque A — suma de lotes: 1205.56 ha
        ('A1N',   121.82::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A1P',   158.37::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A2N',    33.02::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A2P',    39.67::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A2C',     5.97::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A3N',    13.47::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A3P',    14.71::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A3C',    17.88::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A4N',    13.79::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A4P',    38.28::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A5N',    11.13::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A5P',    35.26::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A6N',    11.71::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A6P',    32.54::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A7N',    14.18::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A7P',    30.23::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A8N',    17.64::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A8P',    24.81::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A9N',    20.34::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A9P',    18.41::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A10N',   26.34::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A10P',   11.75::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A11N',   35.45::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A11P',    8.28::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A12',    40.64::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A13',    93.24::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A14',    78.44::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A15',    47.07::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A16N',  124.41::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A16P',   24.46::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A17',    18.34::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A18',    21.23::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),
        ('A19',     2.68::numeric, 'BLOQUE A-Model.pdf (04-11-2026)'),

        -- Bloque B — suma de lotes: 674.89 ha
        ('B1',  45.62::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B2',  40.46::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B3',  22.13::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B4',  20.53::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B5',  11.11::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B6',  15.02::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B7',  14.41::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B8',  22.87::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B9',  15.11::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B10', 11.65::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B11', 12.13::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B12',  7.18::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B13N',20.29::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B13P',20.92::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B14N',44.75::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B14P',55.74::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B15', 22.45::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B16', 19.42::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B17', 53.28::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B18', 14.94::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B19', 15.20::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B20', 79.13::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B21', 17.26::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B22',  5.15::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B23', 54.29::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B24',  5.10::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B25',  3.17::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),
        ('B26',  5.58::numeric, 'BLOQUE B-Model.pdf (04-11-2026)'),

        -- Bloque C — suma de lotes: 728.24 ha
        ('C1',   10.48::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C2',   10.29::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C3',   15.38::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C4N',  10.64::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C4P',   6.95::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C5N',  11.59::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C5P',   6.28::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C6N',   9.41::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C6P',   6.06::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C7N',   5.86::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C7P',   6.11::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C8N',   9.70::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C8P',   5.23::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C9N',   7.01::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C9P',   5.33::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C10',  21.79::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C11N', 11.95::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C11P',  6.14::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C12N',  9.71::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C12P',  3.81::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C13N', 26.01::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C13P',  9.39::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C14N',  4.00::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C14P',  5.82::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C15N',  7.67::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C15P',  4.99::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C16',  38.48::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C17', 123.30::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C18',  38.26::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C19',  34.88::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C20',  34.63::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C21',  36.82::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C22',  39.54::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C23',  43.00::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C24',  48.54::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),
        ('C25',  53.19::numeric, 'BLOQUE C-Model.pdf (04-11-2026)'),

        -- Bloque E — suma de lotes: 266.36 ha
        ('E1',  18.17::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E2',  15.83::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E3',   6.10::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E4',   7.70::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E5',  12.62::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E6',  21.98::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E7',  23.06::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E8',  26.91::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E9',  29.38::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E10', 22.38::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E11', 14.85::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E12', 30.50::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E13', 15.18::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E14',  2.79::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E15',  3.94::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E16', 11.23::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),
        ('E17',  3.74::numeric, 'BLOQUE E-Model.pdf (04-11-2026)'),

        -- Bloque Z — suma de lotes: 199.47 ha
        ('Z1',  22.26::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z2',  21.33::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z3',   8.38::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z4',   5.35::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z5',   4.24::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z6',  44.78::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z7',  43.65::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z8',   3.74::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z9',  31.64::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z10', 11.83::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)'),
        ('Z11',  2.27::numeric, 'BLOQUE Z-Model.pdf (04-11-2026)')
), coincidencias AS (
    SELECT
        lote.id,
        lote.nombre AS nombre_registro,
        area.nombre AS nombre_oficial,
        area.area_ha AS area_oficial,
        area.fuente,
        regexp_replace(upper(btrim(lote.nombre)), '[^A-Z0-9]', '', 'g') AS nombre_normalizado,
        COALESCE(
            NULLIF(lote.metadatos->>'area_ha_base', '')::numeric,
            NULLIF(lote.metadatos->>'area_ha', '')::numeric,
            lote.area_ha,
            0
        ) AS peso_base
    FROM lotes_mapa AS lote
    JOIN areas_reales AS area
      ON regexp_replace(upper(btrim(lote.nombre)), '[^A-Z0-9]', '', 'g') = area.nombre
      OR regexp_replace(upper(btrim(lote.nombre)), '[^A-Z0-9]', '', 'g') ~ ('^' || area.nombre || '[0-9]+$')
    WHERE lote.activo
), totales AS (
    SELECT
        nombre_oficial,
        area_oficial,
        fuente,
        COUNT(*)::numeric AS cantidad,
        SUM(GREATEST(peso_base, 0)) AS suma_pesos
    FROM coincidencias
    GROUP BY nombre_oficial, area_oficial, fuente
), prorrateo AS (
    SELECT
        c.*,
        t.cantidad,
        t.suma_pesos,
        CASE WHEN t.suma_pesos > 0
            THEN c.area_oficial * GREATEST(c.peso_base, 0) / t.suma_pesos
            ELSE c.area_oficial / t.cantidad
        END AS area_calculada,
        ROW_NUMBER() OVER (
            PARTITION BY c.nombre_oficial
            ORDER BY GREATEST(c.peso_base, 0) DESC, c.id
        ) AS orden_residuo
    FROM coincidencias AS c
    JOIN totales AS t USING (nombre_oficial, area_oficial, fuente)
), redondeado AS (
    SELECT
        *,
        ROUND(area_calculada, 4) AS area_meta_redondeada,
        ROUND(area_calculada, 2) AS area_columna_redondeada,
        SUM(ROUND(area_calculada, 4)) OVER (PARTITION BY nombre_oficial) AS suma_meta_redondeada,
        SUM(ROUND(area_calculada, 2)) OVER (PARTITION BY nombre_oficial) AS suma_columna_redondeada
    FROM prorrateo
), asignaciones AS (
    SELECT
        *,
        area_meta_redondeada + CASE WHEN orden_residuo = 1
            THEN area_oficial - suma_meta_redondeada ELSE 0 END AS area_meta_final,
        area_columna_redondeada + CASE WHEN orden_residuo = 1
            THEN area_oficial - suma_columna_redondeada ELSE 0 END AS area_columna_final
    FROM redondeado
), actualizados AS (
    UPDATE lotes_mapa AS lote
    SET area_ha = asignacion.area_columna_final,
        metadatos = jsonb_set(
            jsonb_set(
                jsonb_set(COALESCE(lote.metadatos, '{}'::jsonb), '{area_ha}', to_jsonb(asignacion.area_meta_final), true),
                '{area_ha_fuente}', to_jsonb(asignacion.fuente), true
            ),
            '{area_ha_base}',
            COALESCE(lote.metadatos->'area_ha_base', to_jsonb(asignacion.peso_base)),
            true
        ),
        updated_at = NOW()
    FROM asignaciones AS asignacion
    WHERE lote.id = asignacion.id
    RETURNING asignacion.nombre_oficial
)
SELECT
    (SELECT count(*)::integer FROM areas_reales) AS esperados,
    (SELECT count(DISTINCT nombre_oficial)::integer FROM actualizados) AS actualizados,
    (SELECT count(*)::integer FROM actualizados) AS registros_actualizados,
    COALESCE(
        array_agg(area.nombre) FILTER (
            WHERE NOT EXISTS (
                SELECT 1 FROM lotes_mapa AS lote
                WHERE lote.activo
                  AND (
                    regexp_replace(upper(btrim(lote.nombre)), '[^A-Z0-9]', '', 'g') = area.nombre
                    OR regexp_replace(upper(btrim(lote.nombre)), '[^A-Z0-9]', '', 'g') ~ ('^' || area.nombre || '[0-9]+$')
                  )
            )
        ),
        ARRAY[]::text[]
    ) AS no_encontrados
FROM areas_reales AS area;

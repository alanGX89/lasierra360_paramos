-- ═══════════════════════════════════════════════════════════════════════════════
-- 043 — PROPIEDADES DEL INVENTARIO GENERAL (quién es el dueño de cada bien)
-- Idempotente. Reemplaza el enum fijo 'propio'/'tercero' por un catálogo editable
-- (nombre + logo), para poder agregar nuevos dueños sin tocar código.
-- No se borra ninguna columna existente: inv_gral_items.propiedad/propietario
-- quedan en la tabla (ya sin uso en la aplicación) como respaldo histórico.
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS inv_gral_propiedades (
    id         SERIAL PRIMARY KEY,
    nombre     VARCHAR(120) UNIQUE NOT NULL,
    logo_url   VARCHAR(255),
    activo     BOOLEAN NOT NULL DEFAULT TRUE,
    creado_por INTEGER REFERENCES usuarios(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- La propiedad por defecto: lo que antes era 'propio' pasa a llamarse "Río Verde"
INSERT INTO inv_gral_propiedades (nombre) VALUES ('Río Verde') ON CONFLICT (nombre) DO NOTHING;

ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS propiedad_id INTEGER REFERENCES inv_gral_propiedades(id);

-- Todo lo que hoy es 'propio' (o no tiene propiedad_id todavía) pasa a apuntar a "Río Verde"
UPDATE inv_gral_items SET propiedad_id = (SELECT id FROM inv_gral_propiedades WHERE nombre = 'Río Verde')
WHERE propiedad_id IS NULL AND (propiedad IS NULL OR propiedad = 'propio');

-- Un registro de propiedad por cada "tercero" ya existente, usando el nombre que tenía en "propietario"
INSERT INTO inv_gral_propiedades (nombre)
SELECT DISTINCT trim(propietario) FROM inv_gral_items
WHERE propiedad = 'tercero' AND propietario IS NOT NULL AND trim(propietario) <> ''
ON CONFLICT (nombre) DO NOTHING;

UPDATE inv_gral_items i SET propiedad_id = p.id
FROM inv_gral_propiedades p
WHERE i.propiedad_id IS NULL AND i.propiedad = 'tercero' AND trim(i.propietario) = p.nombre;

-- Lo que quede sin resolver (tercero sin nombre de propietario) también cae en "Río Verde", para no dejar nulos
UPDATE inv_gral_items SET propiedad_id = (SELECT id FROM inv_gral_propiedades WHERE nombre = 'Río Verde')
WHERE propiedad_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_inv_gral_items_propiedad ON inv_gral_items (propiedad_id);

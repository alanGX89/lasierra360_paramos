CREATE EXTENSION IF NOT EXISTS postgis;

-- Agregar columna geoespacial real a lotes_mapa
ALTER TABLE lotes_mapa ADD COLUMN IF NOT EXISTS geometria GEOMETRY(Geometry, 4326);

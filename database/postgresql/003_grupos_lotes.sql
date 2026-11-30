-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN: CREACIÓN DE TABLA GRUPOS DE LOTES (BLOQUES)
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. Crear tabla grupos_lotes
CREATE TABLE IF NOT EXISTS grupos_lotes (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    color VARCHAR(20) DEFAULT '#2e7d32',
    descripcion TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_grupos_lotes_nombre ON grupos_lotes(nombre);

-- Añadir trigger para updated_at si no existe
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_timestamp_grupos_lotes') THEN
        CREATE TRIGGER set_timestamp_grupos_lotes
        BEFORE UPDATE ON grupos_lotes
        FOR EACH ROW
        EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;

-- 2. Alterar tabla lotes_mapa para añadir FK a grupos_lotes
ALTER TABLE lotes_mapa 
ADD COLUMN IF NOT EXISTS grupo_id INTEGER REFERENCES grupos_lotes(id) ON DELETE SET NULL;

-- 3. Migrar datos existentes (de la columna 'zona' a la tabla 'grupos_lotes')
DO $$
DECLARE
    zona_record RECORD;
    nuevo_grupo_id INTEGER;
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'lotes_mapa' AND column_name = 'zona'
    ) THEN
        FOR zona_record IN 
            SELECT DISTINCT zona 
            FROM lotes_mapa 
            WHERE zona IS NOT NULL AND zona != '' AND zona != 'Sin zona'
        LOOP
            INSERT INTO grupos_lotes (nombre)
            VALUES (zona_record.zona)
            RETURNING id INTO nuevo_grupo_id;

            UPDATE lotes_mapa 
            SET grupo_id = nuevo_grupo_id
            WHERE zona = zona_record.zona;
        END LOOP;
    END IF;
END $$;

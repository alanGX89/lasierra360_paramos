-- ===============================================================================
-- MIGRACIÓN: GESTIÓN DE TRACTORES Y FALLAS RECURRENTES
-- ERP LaSierra360
-- ===============================================================================

-- Tabla de Fallas Recurrentes (Catálogo)
CREATE TABLE IF NOT EXISTS fallas_recurrentes (
    id SERIAL PRIMARY KEY,
    nombre_falla VARCHAR(100) NOT NULL,
    descripcion TEXT,
    gravedad VARCHAR(20) DEFAULT 'MEDIA', -- LEVE, MEDIA, GRAVE
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Tractores (Catálogo de unidades físicas)
CREATE TABLE IF NOT EXISTS tractores (
    id SERIAL PRIMARY KEY,
    identificador VARCHAR(50) UNIQUE NOT NULL, -- Ej: Tractor-01
    marca VARCHAR(50),
    modelo VARCHAR(50),
    tipo_propiedad VARCHAR(20) NOT NULL DEFAULT 'PROPIO', -- PROPIO, ALQUILADO
    proveedor VARCHAR(100), -- Nombre del dueño/empresa si es alquilado
    foto_url VARCHAR(255), -- Foto del tractor registrada por Mayerly
    estado_general VARCHAR(20) DEFAULT 'ACTIVO', -- ACTIVO, INACTIVO, DE_BAJA
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indices para Tractores
CREATE INDEX IF NOT EXISTS idx_tractores_propiedad ON tractores(tipo_propiedad);
CREATE INDEX IF NOT EXISTS idx_tractores_estado ON tractores(estado_general);

-- Alteración de la tabla reportes_tractor existente para añadir FKs
-- Primero añadimos las columnas nuevas
ALTER TABLE reportes_tractor ADD COLUMN IF NOT EXISTS tractor_id INTEGER REFERENCES tractores(id) ON DELETE RESTRICT;
ALTER TABLE reportes_tractor ADD COLUMN IF NOT EXISTS falla_recurrente_id INTEGER REFERENCES fallas_recurrentes(id) ON DELETE SET NULL;

-- Indice para las nuevas fks en reportes
CREATE INDEX IF NOT EXISTS idx_reportes_tractor_id ON reportes_tractor(tractor_id);
CREATE INDEX IF NOT EXISTS idx_reportes_falla_id ON reportes_tractor(falla_recurrente_id);

-- Opcional: Para migrar datos existentes, si se requiere (ignoramos si la tabla esta recien creada vacía)
-- ALTER TABLE reportes_tractor DROP COLUMN IF EXISTS tractor_identificador;

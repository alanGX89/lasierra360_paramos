-- 1. Crear tipo estado_contable si no existe
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'estado_contable') THEN
        CREATE TYPE estado_contable AS ENUM ('PENDIENTE', 'PROCESADO');
    END IF;
END $$;

-- 2. Crear Tablas Catálogo
CREATE TABLE IF NOT EXISTS categorias_producto (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) UNIQUE NOT NULL,
    descripcion TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS unidades_medida (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(10) UNIQUE NOT NULL,
    nombre VARCHAR(50) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS monedas (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(3) UNIQUE NOT NULL,
    nombre VARCHAR(50) NOT NULL,
    simbolo VARCHAR(5) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

-- 3. Poblar datos iniciales si están vacías
INSERT INTO categorias_producto (nombre, descripcion) VALUES
('herbicida', 'Control de malezas'),
('insecticida', 'Control de plagas'),
('fungicida', 'Control de hongos y enfermedades'),
('fertilizante', 'Nutrición vegetal'),
('semilla', 'Semillas de cultivos'),
('coadyuvante', 'Aditivos para aplicación'),
('otro', 'Otros insumos')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO unidades_medida (codigo, nombre) VALUES
('L', 'Litros'),
('kg', 'Kilogramos'),
('g', 'Gramos'),
('ml', 'Mililitros'),
('und', 'Unidades'),
('sacos', 'Sacos')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO monedas (codigo, nombre, simbolo) VALUES
('USD', 'Dólar Estadounidense', '$'),
('BOB', 'Boliviano', 'Bs.'),
('EUR', 'Euro', '€')
ON CONFLICT (codigo) DO NOTHING;

-- 4. Actualizar tabla productos (añadir columnas y foráneas)
ALTER TABLE productos 
    ADD COLUMN IF NOT EXISTS unidad_medida_id INTEGER REFERENCES unidades_medida(id),
    ADD COLUMN IF NOT EXISTS categoria_id INTEGER REFERENCES categorias_producto(id),
    ADD COLUMN IF NOT EXISTS concentracion VARCHAR(50) DEFAULT 'No especificada',
    ADD COLUMN IF NOT EXISTS formulacion VARCHAR(100) DEFAULT 'No especificada',
    ADD COLUMN IF NOT EXISTS casa_comercial VARCHAR(100) DEFAULT 'No especificada',
    ADD COLUMN IF NOT EXISTS origen VARCHAR(50) NULL,
    ADD COLUMN IF NOT EXISTS dosis_recomendada VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS area_aplicacion VARCHAR(150) NULL;

-- 5. Migrar datos antiguos a las nuevas columnas
UPDATE productos p
SET 
    unidad_medida_id = (SELECT id FROM unidades_medida WHERE codigo = LOWER(p.unidad::text) OR codigo = p.unidad::text LIMIT 1),
    categoria_id = (SELECT id FROM categorias_producto WHERE nombre = LOWER(p.categoria::text) LIMIT 1),
    nombre_comercial = COALESCE(p.nombre_comercial, p.nombre),
    casa_comercial = COALESCE(p.proveedor, 'No especificada')
WHERE p.unidad_medida_id IS NULL;

-- Para registros que sigan nulos por inconsistencias
UPDATE productos SET unidad_medida_id = 1 WHERE unidad_medida_id IS NULL;
UPDATE productos SET categoria_id = (SELECT id FROM categorias_producto WHERE nombre = 'otro' LIMIT 1) WHERE categoria_id IS NULL;

-- Hacer las columnas requeridas NOT NULL
ALTER TABLE productos 
    ALTER COLUMN unidad_medida_id SET NOT NULL,
    ALTER COLUMN categoria_id SET NOT NULL,
    ALTER COLUMN nombre_comercial SET NOT NULL;

-- 6. Crear tabla inventario_stock
CREATE TABLE IF NOT EXISTS inventario_stock (
    producto_id INTEGER PRIMARY KEY REFERENCES productos(id) ON DELETE CASCADE,
    stock_total DECIMAL(12,4) NOT NULL DEFAULT 0.00,
    ultima_actualizacion TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Rellenar stock inicial desde productos
INSERT INTO inventario_stock (producto_id, stock_total)
SELECT id, stock_actual FROM productos
ON CONFLICT (producto_id) DO NOTHING;

-- 7. Crear tabla lotes_ingreso
CREATE TABLE IF NOT EXISTS lotes_ingreso (
    id SERIAL PRIMARY KEY,
    producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    cantidad_unidades DECIMAL(10,2) NOT NULL,
    capacidad_envase DECIMAL(10,2) NOT NULL,
    fecha_vencimiento DATE NOT NULL,
    fecha_ingreso TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ingresado_por_user INTEGER REFERENCES usuarios(id),
    estado_contable estado_contable DEFAULT 'PENDIENTE'
);

-- 8. Crear tabla precios_costos_log
CREATE TABLE IF NOT EXISTS precios_costos_log (
    id SERIAL PRIMARY KEY,
    lote_ingreso_id INTEGER NOT NULL REFERENCES lotes_ingreso(id) ON DELETE CASCADE,
    precio_unidad_medida DECIMAL(10,2) NOT NULL,
    moneda_id INTEGER NOT NULL REFERENCES monedas(id),
    fecha_asignacion TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    asignado_por_user INTEGER REFERENCES usuarios(id)
);

-- 9. Migrar precios históricos existentes
-- Para productos con precio > 0 y stock actual > 0, crear un lote inicial procesado
DO $$
DECLARE
    r RECORD;
    v_lote_id INT;
    v_usd_id INT;
BEGIN
    SELECT id INTO v_usd_id FROM monedas WHERE codigo = 'USD' LIMIT 1;
    
    FOR r IN SELECT id, stock_actual, precio_unitario, lote, fecha_vencimiento FROM productos WHERE (precio_unitario > 0 OR stock_actual > 0) LOOP
        -- Verificar si ya hay un lote para este producto
        IF NOT EXISTS (SELECT 1 FROM lotes_ingreso WHERE producto_id = r.id) THEN
            INSERT INTO lotes_ingreso (producto_id, cantidad_unidades, capacidad_envase, fecha_vencimiento, estado_contable)
            VALUES (
                r.id, 
                r.stock_actual, 
                1.00, 
                COALESCE(r.fecha_vencimiento, CURRENT_DATE + INTERVAL '1 year'), 
                'PROCESADO'
            ) RETURNING id INTO v_lote_id;
            
            INSERT INTO precios_costos_log (lote_ingreso_id, precio_unidad_medida, moneda_id)
            VALUES (v_lote_id, r.precio_unitario, v_usd_id);
        END IF;
    END LOOP;
END $$;

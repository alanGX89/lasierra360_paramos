-- ============================================================================
-- MIGRACION 002: Sistema de Historial de Inventario
-- ERP LaSierra360
-- Fecha: 2026-02-04
-- Descripcion: Tablas para registrar cargas de inventario y auditoría
-- ============================================================================

-- ============================================================================
-- TABLA: cargas_inventario
-- Registra cada operación de carga (masiva o individual) de inventario
-- ============================================================================
CREATE TABLE IF NOT EXISTS cargas_inventario (
    id SERIAL PRIMARY KEY,
    tipo_carga VARCHAR(20) NOT NULL CHECK (tipo_carga IN ('masiva', 'individual')),
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    fecha_carga TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    archivo_origen VARCHAR(255),                -- Nombre del archivo Excel (si aplica)
    total_productos INTEGER DEFAULT 0,
    productos_nuevos INTEGER DEFAULT 0,
    productos_actualizados INTEGER DEFAULT 0,
    errores INTEGER DEFAULT 0,
    observaciones TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Índices para búsquedas frecuentes
CREATE INDEX IF NOT EXISTS idx_cargas_usuario ON cargas_inventario(usuario_id);
CREATE INDEX IF NOT EXISTS idx_cargas_fecha ON cargas_inventario(fecha_carga DESC);
CREATE INDEX IF NOT EXISTS idx_cargas_tipo ON cargas_inventario(tipo_carga);

COMMENT ON TABLE cargas_inventario IS 'Registro de todas las cargas de inventario realizadas';
COMMENT ON COLUMN cargas_inventario.tipo_carga IS 'masiva: desde Excel, individual: formulario manual';
COMMENT ON COLUMN cargas_inventario.archivo_origen IS 'Nombre del archivo Excel si fue carga masiva';

-- ============================================================================
-- TABLA: cargas_inventario_items
-- Detalle de cada producto procesado en una carga
-- ============================================================================
CREATE TABLE IF NOT EXISTS cargas_inventario_items (
    id SERIAL PRIMARY KEY,
    carga_id INTEGER NOT NULL REFERENCES cargas_inventario(id) ON DELETE CASCADE,
    producto_id INTEGER REFERENCES productos(id),
    fila_excel INTEGER,                         -- Número de fila en el Excel (si aplica)
    accion VARCHAR(20) NOT NULL CHECK (accion IN ('creado', 'actualizado', 'error')),
    datos_originales JSONB,                     -- Datos tal como venían del Excel
    cantidad_anterior DECIMAL(12,4),            -- Stock antes de la operación
    cantidad_nueva DECIMAL(12,4),               -- Stock después de la operación
    mensaje_error TEXT,                         -- Descripción del error si hubo
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_carga_items_carga ON cargas_inventario_items(carga_id);
CREATE INDEX IF NOT EXISTS idx_carga_items_producto ON cargas_inventario_items(producto_id);
CREATE INDEX IF NOT EXISTS idx_carga_items_accion ON cargas_inventario_items(accion);

COMMENT ON TABLE cargas_inventario_items IS 'Detalle de cada producto procesado en una carga';
COMMENT ON COLUMN cargas_inventario_items.datos_originales IS 'JSON con los datos exactos del Excel';

-- ============================================================================
-- MODIFICAR TABLA: productos
-- Agregar campos para trazabilidad y datos del Excel
-- ============================================================================

-- Campo para saber quién creó el producto
ALTER TABLE productos ADD COLUMN IF NOT EXISTS creado_por_id INTEGER REFERENCES usuarios(id);

-- Campo para relacionar con la carga que lo creó
ALTER TABLE productos ADD COLUMN IF NOT EXISTS carga_id INTEGER REFERENCES cargas_inventario(id);

-- Campos adicionales del formato Excel
ALTER TABLE productos ADD COLUMN IF NOT EXISTS tipo_envase VARCHAR(20);
ALTER TABLE productos ADD COLUMN IF NOT EXISTS cantidad_envase DECIMAL(10,4);
ALTER TABLE productos ADD COLUMN IF NOT EXISTS dosis_recomendada DECIMAL(10,4);
ALTER TABLE productos ADD COLUMN IF NOT EXISTS area_aplicacion VARCHAR(100);
ALTER TABLE productos ADD COLUMN IF NOT EXISTS entrada_inicial DECIMAL(12,4);

-- Índice para buscar productos por quien los creó
CREATE INDEX IF NOT EXISTS idx_productos_creado_por ON productos(creado_por_id);
CREATE INDEX IF NOT EXISTS idx_productos_carga ON productos(carga_id);

COMMENT ON COLUMN productos.creado_por_id IS 'Usuario que creó/cargó este producto';
COMMENT ON COLUMN productos.carga_id IS 'Referencia a la carga de inventario que lo creó';
COMMENT ON COLUMN productos.tipo_envase IS 'Tipo de envase: Lt o Kg';
COMMENT ON COLUMN productos.cantidad_envase IS 'Cantidad por envase';
COMMENT ON COLUMN productos.dosis_recomendada IS 'Dosis recomendada de aplicación';
COMMENT ON COLUMN productos.entrada_inicial IS 'Stock de entrada inicial';

-- ============================================================================
-- VISTA: v_historial_cargas
-- Vista para consultar el historial de cargas con información del usuario
-- ============================================================================
CREATE OR REPLACE VIEW v_historial_cargas AS
SELECT
    c.id,
    c.tipo_carga,
    c.fecha_carga,
    c.archivo_origen,
    c.total_productos,
    c.productos_nuevos,
    c.productos_actualizados,
    c.errores,
    c.observaciones,
    u.id AS usuario_id,
    u.username,
    u.nombre_completo AS usuario_nombre,
    u.rol AS usuario_rol
FROM cargas_inventario c
JOIN usuarios u ON c.usuario_id = u.id
ORDER BY c.fecha_carga DESC;

COMMENT ON VIEW v_historial_cargas IS 'Vista de historial de cargas con datos del usuario';

-- ============================================================================
-- VISTA: v_productos_con_creador
-- Vista de productos con información de quién los creó
-- ============================================================================
CREATE OR REPLACE VIEW v_productos_con_creador AS
SELECT
    p.*,
    u.username AS creado_por_username,
    u.nombre_completo AS creado_por_nombre,
    c.fecha_carga,
    c.tipo_carga,
    c.archivo_origen
FROM productos p
LEFT JOIN usuarios u ON p.creado_por_id = u.id
LEFT JOIN cargas_inventario c ON p.carga_id = c.id;

COMMENT ON VIEW v_productos_con_creador IS 'Vista de productos con información de su creador';

-- ============================================================================
-- FIN DE MIGRACION 002
-- ============================================================================

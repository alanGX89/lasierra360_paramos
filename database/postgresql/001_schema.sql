-- ═══════════════════════════════════════════════════════════════════════════════
-- ESQUEMA DE BASE DE DATOS - ERP LaSierra360
-- PostgreSQL 17+
-- ═══════════════════════════════════════════════════════════════════════════════

-- Eliminar tablas si existen (en orden de dependencias)
DROP TABLE IF EXISTS descargos_productos CASCADE;

DROP TABLE IF EXISTS descargos_agroquimicos CASCADE;

DROP TABLE IF EXISTS devoluciones_items CASCADE;

DROP TABLE IF EXISTS devoluciones CASCADE;

DROP TABLE IF EXISTS notas_salida_items CASCADE;

DROP TABLE IF EXISTS notas_salida CASCADE;

DROP TABLE IF EXISTS movimientos_inventario CASCADE;

DROP TABLE IF EXISTS productos CASCADE;

DROP TABLE IF EXISTS orden_productos CASCADE;

DROP TABLE IF EXISTS orden_operadores CASCADE;

DROP TABLE IF EXISTS orden_lotes CASCADE;

DROP TABLE IF EXISTS ordenes CASCADE;

DROP TABLE IF EXISTS lotes_mapa CASCADE;

DROP TABLE IF EXISTS proyectos_mapa CASCADE;

DROP TABLE IF EXISTS contadores CASCADE;

DROP TABLE IF EXISTS usuarios CASCADE;

-- Eliminar tipos ENUM si existen
DROP TYPE IF EXISTS rol_usuario CASCADE;

DROP TYPE IF EXISTS estado_orden CASCADE;

DROP TYPE IF EXISTS estado_nota_salida CASCADE;

DROP TYPE IF EXISTS estado_devolucion CASCADE;

DROP TYPE IF EXISTS estado_descargo CASCADE;

DROP TYPE IF EXISTS categoria_producto CASCADE;

DROP TYPE IF EXISTS unidad_medida CASCADE;

DROP TYPE IF EXISTS tipo_movimiento CASCADE;

DROP TYPE IF EXISTS motivo_devolucion CASCADE;

-- ═══════════════════════════════════════════════════════════════════════════════
-- TIPOS ENUMERADOS (Mejor rendimiento que TEXT con CHECK)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TYPE rol_usuario AS ENUM ('sysadmin', 'gerente', 'tecnico', 'administrativa', 'editor_mapa', 'comercial', 'encargado_agronomo', 'auxiliar_agronomo', 'tecnico_agronomo', 'administrador', 'contador');

CREATE TYPE estado_orden AS ENUM ('borrador', 'pendiente', 'aprobada', 'rechazada', 'ejecutada', 'cancelada');

CREATE TYPE estado_nota_salida AS ENUM ('pendiente', 'despachada', 'entregada', 'cancelada');

CREATE TYPE estado_devolucion AS ENUM ('pendiente', 'aprobada', 'rechazada', 'procesada');

CREATE TYPE estado_descargo AS ENUM ('borrador', 'registrado', 'validado');

CREATE TYPE categoria_producto AS ENUM ('herbicida', 'insecticida', 'fungicida', 'fertilizante', 'semilla', 'coadyuvante', 'otro');

CREATE TYPE unidad_medida AS ENUM ('L', 'kg', 'g', 'ml', 'und', 'sacos');

CREATE TYPE tipo_movimiento AS ENUM ('ingreso', 'salida', 'devolucion', 'ajuste');

CREATE TYPE motivo_devolucion AS ENUM ('sobrante', 'danado', 'vencido', 'error_despacho', 'cambio_orden', 'otro');

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: USUARIOS
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE usuarios (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    nombre_completo VARCHAR(100) NOT NULL,
    email VARCHAR(100),
    rol rol_usuario NOT NULL DEFAULT 'tecnico',
    ci VARCHAR(20),
    fecha_nacimiento DATE,
    activo BOOLEAN DEFAULT TRUE,
    ultimo_acceso TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices
CREATE INDEX idx_usuarios_rol ON usuarios (rol);

CREATE INDEX idx_usuarios_activo ON usuarios (activo)
WHERE
    activo = TRUE;

CREATE INDEX idx_usuarios_username_activo ON usuarios (username, activo);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: CONTADORES (Unificada para todos los documentos)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE contadores (
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL, -- 'OA', 'NS', 'DEV', 'DA'
    clave VARCHAR(30) NOT NULL, -- 'VER25_26', 'INV26', '2026'
    ultimo_numero INTEGER DEFAULT 0,
    UNIQUE (tipo, clave)
);

CREATE INDEX idx_contadores_tipo_clave ON contadores (tipo, clave);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: ORDENES DE APLICACION
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE ordenes (
    id SERIAL PRIMARY KEY,
    numero_orden VARCHAR(20) UNIQUE NOT NULL,
    fecha_orden DATE NOT NULL,
    hora_orden TIME,
    fecha_ejecucion DATE,
    dias_estimados SMALLINT DEFAULT 1 CHECK (dias_estimados > 0),
    fecha_culminacion TIMESTAMP WITH TIME ZONE,
    propiedad VARCHAR(50) DEFAULT 'RIO VERDE',
    campania VARCHAR(20) NOT NULL CHECK (
        campania IN ('VERANO', 'INVIERNO')
    ),
    turno_recomendado VARCHAR(50),
    horario_especifico VARCHAR(100),
    tecnico VARCHAR(100) NOT NULL,
    tecnico_id INTEGER REFERENCES usuarios (id),
    cultivo VARCHAR(50) NOT NULL,
    otro_cultivo VARCHAR(100),
    variedad VARCHAR(100),
    ciclo_variedad VARCHAR(50),
    autoriza VARCHAR(100),
    autoriza_id INTEGER REFERENCES usuarios (id),
    numero_operadores SMALLINT DEFAULT 1 CHECK (numero_operadores > 0),
    comentarios_supervisor TEXT,
    area_total DECIMAL(10, 2) DEFAULT 0 CHECK (area_total >= 0),
    tipo_proceso VARCHAR(20) DEFAULT 'fumigacion',
    datos_proceso JSONB DEFAULT '{}',
    firma_recepcion TEXT,
    firma_operador TEXT,
    auxiliar_id INTEGER REFERENCES usuarios (id),
    auxiliar_nombre VARCHAR(100),
    estado estado_orden DEFAULT 'borrador',
    motivo_rechazo TEXT,
    fecha_aprobacion TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices para consultas frecuentes
CREATE INDEX idx_ordenes_estado ON ordenes (estado);

CREATE INDEX idx_ordenes_fecha ON ordenes (fecha_orden DESC);

CREATE INDEX idx_ordenes_tecnico ON ordenes (tecnico_id);

CREATE INDEX idx_ordenes_campania ON ordenes (campania);

CREATE INDEX idx_ordenes_estado_fecha ON ordenes (estado, fecha_orden DESC);

CREATE INDEX idx_ordenes_pendientes ON ordenes (estado, created_at)
WHERE
    estado = 'pendiente';

CREATE INDEX idx_ordenes_aprobadas ON ordenes (estado, fecha_aprobacion)
WHERE
    estado = 'aprobada';

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: LOTES DE ORDEN
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE orden_lotes (
    id SERIAL PRIMARY KEY,
    orden_id INTEGER NOT NULL REFERENCES ordenes (id) ON DELETE CASCADE,
    lote VARCHAR(50) NOT NULL,
    hectareas DECIMAL(8, 2) CHECK (hectareas > 0),
    operador_asignado SMALLINT
);

CREATE INDEX idx_orden_lotes_orden ON orden_lotes (orden_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: OPERADORES DE ORDEN
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE orden_operadores (
    id SERIAL PRIMARY KEY,
    orden_id INTEGER NOT NULL REFERENCES ordenes (id) ON DELETE CASCADE,
    numero_operador SMALLINT NOT NULL CHECK (numero_operador > 0),
    nombre_operador VARCHAR(100),
    maquina VARCHAR(100)
);

CREATE INDEX idx_orden_operadores_orden ON orden_operadores (orden_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: PRODUCTOS DE ORDEN
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE orden_productos (
    id SERIAL PRIMARY KEY,
    orden_id INTEGER NOT NULL REFERENCES ordenes (id) ON DELETE CASCADE,
    nombre_producto VARCHAR(150) NOT NULL,
    ingrediente_activo VARCHAR(150),
    segmento VARCHAR(50),
    dosis DECIMAL(10, 4) CHECK (dosis > 0),
    unidad unidad_medida DEFAULT 'L',
    cantidad_total DECIMAL(12, 4) CHECK (cantidad_total >= 0),
    es_excepcion BOOLEAN DEFAULT FALSE,
    excepcion_lotes TEXT -- JSON array de lotes
);

CREATE INDEX idx_orden_productos_orden ON orden_productos (orden_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: PRODUCTOS (INVENTARIO)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE productos (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(20) UNIQUE,
    nombre VARCHAR(150) NOT NULL,
    nombre_comercial VARCHAR(150),
    ingrediente_activo VARCHAR(150),
    categoria categoria_producto DEFAULT 'otro',
    segmento VARCHAR(50),
    unidad unidad_medida DEFAULT 'L',
    capacidad_envase DECIMAL(10, 2) DEFAULT 1.00 CHECK (capacidad_envase > 0),
    stock_actual DECIMAL(12, 4) DEFAULT 0 CHECK (stock_actual >= 0),
    stock_minimo DECIMAL(12, 4) DEFAULT 0 CHECK (stock_minimo >= 0),
    stock_maximo DECIMAL(12, 4),
    precio_unitario DECIMAL(12, 2) DEFAULT 0 CHECK (precio_unitario >= 0),
    proveedor VARCHAR(150),
    ubicacion_bodega VARCHAR(100),
    lote VARCHAR(50),
    fecha_vencimiento DATE,
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices
CREATE INDEX idx_productos_categoria ON productos (categoria);

CREATE INDEX idx_productos_activo ON productos (activo)
WHERE
    activo = TRUE;

CREATE INDEX idx_productos_stock_bajo ON productos (stock_actual, stock_minimo)
WHERE
    activo = TRUE;

CREATE INDEX idx_productos_nombre ON productos (nombre);

CREATE INDEX idx_productos_vencimiento ON productos (fecha_vencimiento)
WHERE
    fecha_vencimiento IS NOT NULL;

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: MOVIMIENTOS DE INVENTARIO
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE movimientos_inventario (
    id SERIAL PRIMARY KEY,
    producto_id INTEGER NOT NULL REFERENCES productos (id),
    tipo tipo_movimiento NOT NULL,
    cantidad DECIMAL(12, 4) NOT NULL,
    stock_anterior DECIMAL(12, 4),
    stock_resultante DECIMAL(12, 4),
    motivo TEXT,
    documento_tipo VARCHAR(10), -- 'OA', 'NS', 'DEV', 'DA', 'AJUSTE'
    documento_id INTEGER,
    usuario_id INTEGER REFERENCES usuarios (id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_movimientos_producto ON movimientos_inventario (producto_id);

CREATE INDEX idx_movimientos_fecha ON movimientos_inventario (created_at DESC);

CREATE INDEX idx_movimientos_documento ON movimientos_inventario (documento_tipo, documento_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: NOTAS DE SALIDA
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE notas_salida (
    id SERIAL PRIMARY KEY,
    numero_ns VARCHAR(20) UNIQUE NOT NULL,
    orden_aplicacion_id INTEGER REFERENCES ordenes (id),
    numero_oa VARCHAR(20),
    fecha_emision DATE NOT NULL,
    fecha_despacho TIMESTAMP WITH TIME ZONE,
    fecha_entrega TIMESTAMP WITH TIME ZONE,
    despachado_por VARCHAR(100),
    despachado_por_id INTEGER REFERENCES usuarios (id),
    recibido_por VARCHAR(100),
    recibido_por_id INTEGER REFERENCES usuarios (id),
    observaciones TEXT,
    firma_despacho TEXT,
    firma_recepcion TEXT,
    estado estado_nota_salida DEFAULT 'pendiente',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ns_estado ON notas_salida (estado);

CREATE INDEX idx_ns_orden ON notas_salida (orden_aplicacion_id);

CREATE INDEX idx_ns_fecha ON notas_salida (fecha_emision DESC);

CREATE INDEX idx_ns_pendientes ON notas_salida (estado, created_at)
WHERE
    estado = 'pendiente';

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: ITEMS DE NOTA DE SALIDA
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE notas_salida_items (
    id SERIAL PRIMARY KEY,
    nota_salida_id INTEGER NOT NULL REFERENCES notas_salida (id) ON DELETE CASCADE,
    producto_id INTEGER REFERENCES productos (id),
    producto_nombre VARCHAR(150) NOT NULL,
    cantidad_solicitada DECIMAL(12, 4) DEFAULT 0,
    cantidad_despachada DECIMAL(12, 4) NOT NULL CHECK (cantidad_despachada >= 0),
    unidad unidad_medida,
    lote VARCHAR(50),
    fecha_vencimiento DATE,
    observaciones TEXT
);

CREATE INDEX idx_ns_items_nota ON notas_salida_items (nota_salida_id);

CREATE INDEX idx_ns_items_producto ON notas_salida_items (producto_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: DEVOLUCIONES
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE devoluciones (
    id SERIAL PRIMARY KEY,
    numero_dev VARCHAR(20) UNIQUE NOT NULL,
    nota_salida_id INTEGER REFERENCES notas_salida (id),
    numero_ns VARCHAR(20),
    orden_aplicacion_id INTEGER REFERENCES ordenes (id),
    numero_oa VARCHAR(20),
    fecha_devolucion DATE NOT NULL,
    motivo_general motivo_devolucion DEFAULT 'sobrante',
    observaciones TEXT,
    devuelto_por VARCHAR(100),
    devuelto_por_id INTEGER REFERENCES usuarios (id),
    recibido_por VARCHAR(100),
    recibido_por_id INTEGER REFERENCES usuarios (id),
    fecha_recepcion TIMESTAMP WITH TIME ZONE,
    aprobado_por VARCHAR(100),
    aprobado_por_id INTEGER REFERENCES usuarios (id),
    fecha_aprobacion TIMESTAMP WITH TIME ZONE,
    motivo_rechazo TEXT,
    firma_devolucion TEXT,
    firma_recepcion TEXT,
    estado estado_devolucion DEFAULT 'pendiente',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dev_estado ON devoluciones (estado);

CREATE INDEX idx_dev_ns ON devoluciones (nota_salida_id);

CREATE INDEX idx_dev_orden ON devoluciones (orden_aplicacion_id);

CREATE INDEX idx_dev_pendientes ON devoluciones (estado, created_at)
WHERE
    estado = 'pendiente';

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: ITEMS DE DEVOLUCION
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE devoluciones_items (
    id SERIAL PRIMARY KEY,
    devolucion_id INTEGER NOT NULL REFERENCES devoluciones (id) ON DELETE CASCADE,
    producto_id INTEGER REFERENCES productos (id),
    producto_nombre VARCHAR(150) NOT NULL,
    cantidad_original DECIMAL(12, 4) DEFAULT 0,
    cantidad_devuelta DECIMAL(12, 4) NOT NULL CHECK (cantidad_devuelta > 0),
    unidad unidad_medida,
    motivo motivo_devolucion DEFAULT 'sobrante',
    estado_producto VARCHAR(20) DEFAULT 'bueno',
    observaciones TEXT
);

CREATE INDEX idx_dev_items_devolucion ON devoluciones_items (devolucion_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: DESCARGOS DE AGROQUIMICOS
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE descargos_agroquimicos (
    id SERIAL PRIMARY KEY,
    numero_da VARCHAR(20) UNIQUE NOT NULL,
    orden_aplicacion_id INTEGER REFERENCES ordenes (id),
    numero_oa VARCHAR(20),
    nota_salida_id INTEGER REFERENCES notas_salida (id),
    numero_ns VARCHAR(20),
    fecha_aplicacion DATE NOT NULL,
    hora_inicio TIME,
    hora_fin TIME,
    lotes_aplicados TEXT,
    area_aplicada DECIMAL(10, 2) DEFAULT 0 CHECK (area_aplicada >= 0),
    condiciones_climaticas TEXT,
    temperatura DECIMAL(4, 1),
    humedad DECIMAL(5, 2),
    velocidad_viento DECIMAL(5, 2),
    ejecutado_por VARCHAR(100),
    ejecutado_por_id INTEGER REFERENCES usuarios (id),
    operadores_campo TEXT,
    maquinaria_utilizada TEXT,
    observaciones TEXT,
    incidencias TEXT,
    firma_tecnico TEXT,
    estado estado_descargo DEFAULT 'borrador',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_da_estado ON descargos_agroquimicos (estado);

CREATE INDEX idx_da_orden ON descargos_agroquimicos (orden_aplicacion_id);

CREATE INDEX idx_da_fecha ON descargos_agroquimicos (fecha_aplicacion DESC);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: PRODUCTOS DE DESCARGO
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE descargos_productos (
    id SERIAL PRIMARY KEY,
    descargo_id INTEGER NOT NULL REFERENCES descargos_agroquimicos (id) ON DELETE CASCADE,
    producto_id INTEGER REFERENCES productos (id),
    producto_nombre VARCHAR(150) NOT NULL,
    cantidad_despachada DECIMAL(12, 4) DEFAULT 0,
    cantidad_aplicada DECIMAL(12, 4) NOT NULL CHECK (cantidad_aplicada >= 0),
    cantidad_devuelta DECIMAL(12, 4) DEFAULT 0,
    unidad unidad_medida,
    dosis_real DECIMAL(10, 4),
    observaciones TEXT
);

CREATE INDEX idx_da_productos_descargo ON descargos_productos (descargo_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: PROYECTOS DE MAPA
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE proyectos_mapa (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    archivo_svg VARCHAR(255) NOT NULL,
    ancho INTEGER DEFAULT 816,
    alto INTEGER DEFAULT 1056,
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_mapas_activo ON proyectos_mapa (activo)
WHERE
    activo = TRUE;

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: LOTES DE MAPA
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE lotes_mapa (
    id SERIAL PRIMARY KEY,
    proyecto_id INTEGER NOT NULL REFERENCES proyectos_mapa (id) ON DELETE CASCADE,
    nombre VARCHAR(50) NOT NULL,
    coordenadas JSONB NOT NULL, -- PostgreSQL JSONB para mejor rendimiento
    color VARCHAR(10) DEFAULT '#c62828',
    color_relleno VARCHAR(10) DEFAULT '#2d4769',
    opacidad DECIMAL(3, 2) DEFAULT 0.30 CHECK (
        opacidad >= 0
        AND opacidad <= 1
    ),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_lotes_mapa_proyecto ON lotes_mapa (proyecto_id);

CREATE INDEX idx_lotes_mapa_nombre ON lotes_mapa (nombre);

-- ═══════════════════════════════════════════════════════════════════════════════
-- FUNCIONES Y TRIGGERS
-- ═══════════════════════════════════════════════════════════════════════════════

-- Funcion para actualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers para updated_at
CREATE TRIGGER update_usuarios_updated_at BEFORE UPDATE ON usuarios
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ordenes_updated_at BEFORE UPDATE ON ordenes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_productos_updated_at BEFORE UPDATE ON productos
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notas_salida_updated_at BEFORE UPDATE ON notas_salida
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_devoluciones_updated_at BEFORE UPDATE ON devoluciones
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_descargos_updated_at BEFORE UPDATE ON descargos_agroquimicos
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ═══════════════════════════════════════════════════════════════════════════════
-- FUNCION: Obtener proximo numero de documento
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION obtener_proximo_numero(
    p_tipo VARCHAR,
    p_clave VARCHAR
) RETURNS INTEGER AS $$
DECLARE
    v_numero INTEGER;
BEGIN
    -- Intenta actualizar e incrementar
    UPDATE contadores
    SET ultimo_numero = ultimo_numero + 1
    WHERE tipo = p_tipo AND clave = p_clave
    RETURNING ultimo_numero INTO v_numero;

    -- Si no existe, crear
    IF v_numero IS NULL THEN
        INSERT INTO contadores (tipo, clave, ultimo_numero)
        VALUES (p_tipo, p_clave, 1)
        RETURNING ultimo_numero INTO v_numero;
    END IF;

    RETURN v_numero;
END;
$$ LANGUAGE plpgsql;

-- ═══════════════════════════════════════════════════════════════════════════════
-- VISTAS UTILES
-- ═══════════════════════════════════════════════════════════════════════════════

-- Vista: Ordenes con detalles
CREATE OR REPLACE VIEW v_ordenes_detalle AS
SELECT
    o.*,
    u_tec.nombre_completo AS tecnico_nombre,
    u_aut.nombre_completo AS autoriza_nombre,
    (
        SELECT COUNT(*)
        FROM orden_lotes
        WHERE
            orden_id = o.id
    ) AS total_lotes,
    (
        SELECT COUNT(*)
        FROM orden_productos
        WHERE
            orden_id = o.id
    ) AS total_productos
FROM
    ordenes o
    LEFT JOIN usuarios u_tec ON o.tecnico_id = u_tec.id
    LEFT JOIN usuarios u_aut ON o.autoriza_id = u_aut.id;

-- Vista: Productos con stock bajo
CREATE OR REPLACE VIEW v_productos_stock_bajo AS
SELECT *
FROM productos
WHERE
    activo = TRUE
    AND stock_actual <= stock_minimo
ORDER BY (
        stock_actual / NULLIF(stock_minimo, 0)
    );

-- Vista: Resumen de inventario por categoria
CREATE OR REPLACE VIEW v_inventario_resumen AS
SELECT
    categoria,
    COUNT(*) AS total_productos,
    SUM(stock_actual) AS stock_total,
    SUM(
        stock_actual * precio_unitario
    ) AS valor_total,
    SUM(
        CASE
            WHEN stock_actual <= stock_minimo THEN 1
            ELSE 0
        END
    ) AS con_stock_bajo
FROM productos
WHERE
    activo = TRUE
GROUP BY
    categoria;

-- Vista: Inventario formato Excel (Mayerly)
CREATE OR REPLACE VIEW v_inventario_excel AS
SELECT 
    p.nombre_comercial AS "Descripción",
    p.ingrediente_activo AS "Ingrediente Activo",
    p.segmento AS "Segmentos",
    NULL AS "Concentracion gr/lt o kg",
    NULL AS "Cant. in/ha",
    p.proveedor AS "Casa comercial",
    p.unidad AS "Med.",
    COALESCE((SELECT SUM(cantidad) FROM movimientos_inventario WHERE producto_id = p.id AND tipo = 'ingreso'), 0) AS "Entrada",
    COALESCE((SELECT SUM(cantidad) FROM movimientos_inventario WHERE producto_id = p.id AND tipo = 'salida'), 0) AS "Salida",
    COALESCE((SELECT SUM(cantidad) FROM movimientos_inventario WHERE producto_id = p.id AND tipo = 'devolucion'), 0) AS "Devoluciones",
    p.stock_actual AS "Stock",
    p.capacidad_envase AS "Envase (Lt o Kg)",
    (p.stock_actual / p.capacidad_envase) AS "Cantidad del envase",
    p.fecha_vencimiento AS "Fecha de Vencimiento"
FROM productos p
WHERE p.activo = TRUE;

-- Vista: Estadisticas de ordenes por estado
CREATE OR REPLACE VIEW v_ordenes_estadisticas AS
SELECT estado, COUNT(*) AS cantidad, SUM(area_total) AS area_total
FROM ordenes
GROUP BY
    estado;

-- ═══════════════════════════════════════════════════════════════════════════════
-- DATOS INICIALES
-- ═══════════════════════════════════════════════════════════════════════════════

-- Usuarios del sistema (passwords: bcrypt hash de 'password123')
-- Los passwords reales se insertaran desde el backend con bcrypt
/*
INSERT INTO usuarios (username, password, nombre_completo, email, rol) VALUES
('ricardo', '$2a$10$placeholder', 'Ricardo', 'ricardo@lasierra360.com', 'gerente'),
('franklin', '$2a$10$placeholder', 'Franklin', 'franklin@lasierra360.com', 'tecnico'),
('mayerly', '$2a$10$placeholder', 'Mayerly', 'mayerly@lasierra360.com', 'administrativa'),
('editor_mapa', '$2a$10$placeholder', 'Editor de Mapas', 'editor@lasierra360.com', 'editor_mapa');
*/
-- Contadores iniciales
INSERT INTO
    contadores (tipo, clave, ultimo_numero)
VALUES ('OA', 'VER25_26', 0),
    ('OA', 'INV26', 0),
    ('NS', '2026', 0),
    ('DEV', '2026', 0),
    ('DA', '2026', 0);

-- ═══════════════════════════════════════════════════════════════════════════════
-- COMENTARIOS EN TABLAS (Documentacion)
-- ═══════════════════════════════════════════════════════════════════════════════

COMMENT ON TABLE usuarios IS 'Usuarios del sistema con roles: gerente, tecnico, administrativa, editor_mapa';

COMMENT ON TABLE ordenes IS 'Ordenes de Aplicacion (OA) - Documento principal del flujo';

COMMENT ON TABLE notas_salida IS 'Notas de Salida (NS) - Despacho de productos del inventario';

COMMENT ON TABLE devoluciones IS 'Devoluciones (DEV) - Productos no utilizados que regresan al inventario';

COMMENT ON TABLE descargos_agroquimicos IS 'Descargos (DA) - Registro del uso real de productos en campo';

COMMENT ON TABLE productos IS 'Catalogo de productos del inventario (agroquimicos, semillas, etc.)';

COMMENT ON TABLE movimientos_inventario IS 'Historial de todos los movimientos del inventario';

COMMENT ON TABLE proyectos_mapa IS 'Proyectos de mapas SVG para dibujar lotes';

COMMENT ON TABLE lotes_mapa IS 'Lotes dibujados sobre los mapas SVG';

-- Verificacion final
SELECT 'Esquema creado exitosamente' AS resultado;
-- ═══════════════════════════════════════════════════════════════════════════════
-- Migración 036: Personal y Comedor (raciones servidas y víveres)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Quién come (personal interno, externo, grupos y visitas), cuántas raciones se
-- sirvieron cada día en cada comida, y los víveres: compras, salidas a la
-- cocina y saldo. Con eso sale el costo por ración y lo que se le cobra a cada
-- empresa externa.
-- Solo crea tablas nuevas: no toca ningún dato existente.

-- Quién come: una persona o un grupo (cuadrilla, equipo de cosecha…)
CREATE TABLE IF NOT EXISTS comedor_comensales (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('interno', 'externo', 'visita')),
    es_grupo BOOLEAN NOT NULL DEFAULT FALSE,
    personas INTEGER NOT NULL DEFAULT 1 CHECK (personas > 0),   -- cuántos son, si es grupo
    empresa VARCHAR(150),                      -- externo: a quién se le cobra · visita: de dónde viene
    cargo VARCHAR(120),                        -- cargo o motivo de la visita
    ci VARCHAR(30),
    comidas VARCHAR(40) NOT NULL DEFAULT 'desayuno,almuerzo,cena',   -- las que come normalmente
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    observaciones TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_comedor_comensales_tipo ON comedor_comensales (tipo, activo);

-- Raciones servidas: una fila por día, comida y comensal (en un grupo, cuántos comieron)
CREATE TABLE IF NOT EXISTS comedor_raciones (
    id SERIAL PRIMARY KEY,
    fecha DATE NOT NULL,
    comida VARCHAR(10) NOT NULL CHECK (comida IN ('desayuno', 'almuerzo', 'cena')),
    comensal_id INTEGER NOT NULL REFERENCES comedor_comensales (id),
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    -- Copia del momento: si después el comensal cambia de tipo o empresa, lo ya servido no cambia
    tipo VARCHAR(10) NOT NULL,
    empresa VARCHAR(150),
    registrado_por VARCHAR(120),
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (fecha, comida, comensal_id)
);
CREATE INDEX IF NOT EXISTS ix_comedor_raciones_fecha ON comedor_raciones (fecha);

-- Víveres
CREATE TABLE IF NOT EXISTS comedor_productos (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    unidad VARCHAR(20) NOT NULL DEFAULT 'kg',
    categoria VARCHAR(40) NOT NULL DEFAULT 'abarrotes',
    minimo NUMERIC(12, 2),                     -- por debajo, avisa que hay que comprar
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_comedor_productos_nombre ON comedor_productos (upper(nombre));

CREATE SEQUENCE IF NOT EXISTS comedor_registro_seq;

CREATE TABLE IF NOT EXISTS comedor_movimientos (
    id SERIAL PRIMARY KEY,
    registro VARCHAR(30) NOT NULL,             -- agrupa las líneas de una compra o salida: COMPRA-12, SALIDA-40
    producto_id INTEGER NOT NULL REFERENCES comedor_productos (id),
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('ingreso', 'salida', 'ajuste')),
    fecha DATE NOT NULL,
    cantidad NUMERIC(12, 3) NOT NULL CHECK (cantidad <> 0),   -- ajuste: + o −
    precio_unitario NUMERIC(12, 2),            -- en las compras (Bs por unidad)
    proveedor VARCHAR(150),
    factura VARCHAR(60),
    observaciones TEXT,
    anulado BOOLEAN NOT NULL DEFAULT FALSE,
    motivo_anulacion TEXT,
    anulado_por VARCHAR(120),
    anulado_en TIMESTAMPTZ,
    creado_por VARCHAR(120),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CHECK (tipo = 'ajuste' OR cantidad > 0)
);
CREATE INDEX IF NOT EXISTS ix_comedor_mov_producto ON comedor_movimientos (producto_id);
CREATE INDEX IF NOT EXISTS ix_comedor_mov_fecha ON comedor_movimientos (fecha);

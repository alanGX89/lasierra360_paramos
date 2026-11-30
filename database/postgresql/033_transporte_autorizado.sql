-- ═══════════════════════════════════════════════════════════════════════════════
-- 033 · Transporte autorizado para la cosecha (ficha técnica de camiones)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Reemplaza la "FICHA TECNICA RIO VERDE" en Excel: empresas de transporte, sus
-- camiones y choferes (con fotos y vencimientos de documentos) y la
-- AUTORIZACIÓN de un chofer con un camión para una campaña, que es lo que se
-- imprime como carnet (con QR para verificar en garita o balanza).
-- Las Órdenes de Carga eligen de aquí el camión y se completan solas.
-- Solo crea tablas nuevas; no toca datos existentes. Idempotente.

CREATE TABLE IF NOT EXISTS transporte_empresas (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    contacto VARCHAR(120),
    telefono VARCHAR(40),
    nit VARCHAR(30),
    observaciones TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transporte_choferes (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER REFERENCES transporte_empresas (id),
    nombre VARCHAR(120) NOT NULL,
    ci VARCHAR(30),
    celular VARCHAR(30),
    licencia_numero VARCHAR(30),
    licencia_categoria VARCHAR(10),
    licencia_vence DATE,
    foto VARCHAR(255),
    observaciones TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transporte_camiones (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER REFERENCES transporte_empresas (id),
    placa VARCHAR(20) NOT NULL,                -- normalizada: "5668-RCA"
    marca VARCHAR(60),
    modelo VARCHAR(60),
    color VARCHAR(40),
    tipo_camion VARCHAR(40),                   -- semirremolque, chato, volqueta…
    capacidad_tn NUMERIC(8, 2),
    tara_kg NUMERIC(10, 1),
    soat_vence DATE,
    inspeccion_vence DATE,
    foto_frente VARCHAR(255),
    foto_lateral VARCHAR(255),
    observaciones TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_transporte_camiones_placa ON transporte_camiones (placa);

CREATE TABLE IF NOT EXISTS transporte_autorizaciones (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,        -- TR-26-001
    token VARCHAR(64) NOT NULL UNIQUE,         -- enlace del carnet y del QR (no adivinable)
    chofer_id INTEGER NOT NULL REFERENCES transporte_choferes (id),
    camion_id INTEGER NOT NULL REFERENCES transporte_camiones (id),
    campania VARCHAR(40),
    propiedad VARCHAR(60) DEFAULT 'RIO VERDE',
    desde DATE NOT NULL,
    hasta DATE NOT NULL,
    estado VARCHAR(12) NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente', 'suspendida')),
    motivo_suspension TEXT,
    observaciones TEXT,
    creado_por VARCHAR(120),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CHECK (hasta >= desde)
);
CREATE INDEX IF NOT EXISTS ix_transporte_aut_camion ON transporte_autorizaciones (camion_id);
CREATE INDEX IF NOT EXISTS ix_transporte_aut_chofer ON transporte_autorizaciones (chofer_id);

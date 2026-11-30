-- ═══════════════════════════════════════════════════════════════════════════════
-- 031 — INVENTARIO GENERAL (equipos, herramientas y bienes de la propiedad)
-- Idempotente. Distinto del inventario de agroquímicos (productos/stock): aquí
-- van los bienes que no se consumen — herramientas del taller, bombas, tanques,
-- motos, paneles, equipos de laboratorio, mobiliario de la vivienda…
-- Cada ítem tiene su código interno (RV-TAL-001), fotos y un historial de cambios.
-- También la aplica init.js al arrancar el servidor.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS inv_gral_categorias (
    id       SERIAL PRIMARY KEY,
    codigo   VARCHAR(4)  UNIQUE NOT NULL,     -- prefijo del código interno: TAL, CAB…
    nombre   VARCHAR(60) UNIQUE NOT NULL,
    color    VARCHAR(9)  NOT NULL DEFAULT '#64748b',
    icono    VARCHAR(40) NOT NULL DEFAULT 'fa-box',
    orden    SMALLINT    NOT NULL DEFAULT 0
);

INSERT INTO inv_gral_categorias (codigo, nombre, color, icono, orden) VALUES
    ('TAL', 'Taller y herramientas',          '#15803d', 'fa-tools',          1),
    ('VEH', 'Vehículos y equipos de campo',   '#7c3aed', 'fa-motorcycle',     4),
    ('LAB', 'Laboratorio de granos y pesaje', '#0d9488', 'fa-flask',          5),
    ('TEC', 'Comunicación y tecnología',      '#4f46e5', 'fa-wifi',           6),
    ('OFI', 'Oficina',                        '#475569', 'fa-paperclip',      7),
    ('MOB', 'Mobiliario y vivienda',          '#a16207', 'fa-couch',          8)
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS inv_gral_items (
    id                 SERIAL PRIMARY KEY,
    codigo             VARCHAR(20) UNIQUE NOT NULL,          -- RV-TAL-001
    numero_origen      INTEGER,                              -- N° en el inventario en papel / PDF
    categoria_id       INTEGER NOT NULL REFERENCES inv_gral_categorias(id),
    articulo           VARCHAR(120) NOT NULL,
    descripcion        TEXT,
    marca              VARCHAR(80),
    modelo             VARCHAR(80),
    numero_serie       VARCHAR(80),
    estado             VARCHAR(20) NOT NULL DEFAULT 'Usado'  -- cómo llegó: Nuevo / Usado / Nuevo / Usado
                       CHECK (estado IN ('Nuevo', 'Usado', 'Nuevo / Usado')),
    condicion          VARCHAR(20)                           -- cómo está hoy (null = sin evaluar)
                       CHECK (condicion IS NULL OR condicion IN ('bueno', 'regular', 'malo', 'en_reparacion', 'de_baja')),
    cantidad           NUMERIC(10,2),                        -- null = a confirmar
    unidad             VARCHAR(20) NOT NULL DEFAULT 'unidad',
    ubicacion          VARCHAR(80),                          -- Taller, Galpón, Vivienda, Oficina, Campo…
    responsable        VARCHAR(120),                         -- quién lo tiene a cargo
    propiedad          VARCHAR(10) NOT NULL DEFAULT 'propio' CHECK (propiedad IN ('propio', 'tercero')),
    propietario        VARCHAR(120),                         -- si es de un tercero
    fecha_adquisicion  DATE,
    valor_estimado     NUMERIC(14,2),
    moneda             VARCHAR(3) NOT NULL DEFAULT 'Bs' CHECK (moneda IN ('Bs', 'USD')),
    fecha_inventario   DATE,                                 -- última vez que se contó/vio
    observaciones      TEXT,
    activo             BOOLEAN NOT NULL DEFAULT TRUE,        -- false = dado de baja
    motivo_baja        TEXT,
    creado_por         INTEGER REFERENCES usuarios(id),
    created_at         TIMESTAMPTZ DEFAULT NOW(),
    updated_at         TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inv_gral_items_categoria ON inv_gral_items (categoria_id);
CREATE INDEX IF NOT EXISTS idx_inv_gral_items_activo    ON inv_gral_items (activo);

CREATE TABLE IF NOT EXISTS inv_gral_fotos (
    id           SERIAL PRIMARY KEY,
    item_id      INTEGER NOT NULL REFERENCES inv_gral_items(id) ON DELETE CASCADE,
    url          VARCHAR(255) NOT NULL,
    es_principal BOOLEAN NOT NULL DEFAULT FALSE,
    subido_por   INTEGER REFERENCES usuarios(id),
    created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inv_gral_fotos_item ON inv_gral_fotos (item_id);

-- Historial: alta, cambios (qué campo, de qué a qué), fotos, baja
CREATE TABLE IF NOT EXISTS inv_gral_movimientos (
    id          SERIAL PRIMARY KEY,
    item_id     INTEGER NOT NULL REFERENCES inv_gral_items(id) ON DELETE CASCADE,
    tipo        VARCHAR(20) NOT NULL,                    -- alta, edicion, foto, baja, reactivacion
    detalle     TEXT,
    usuario     VARCHAR(120),
    usuario_id  INTEGER REFERENCES usuarios(id),
    created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inv_gral_mov_item ON inv_gral_movimientos (item_id, created_at DESC);

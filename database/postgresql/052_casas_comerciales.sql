-- ═══════════════════════════════════════════════════════════════════════════════
-- 052 — CASAS COMERCIALES (proveedores de agroquímicos)
-- Aditiva: NO modifica la tabla productos ni ninguna lógica de inventario
-- existente. "casa_comercial" y "proveedor" en productos siguen siendo texto
-- libre; este catálogo es un registro aparte (contacto, teléfono, etc.) que
-- se relaciona con productos por nombre/alias, solo para mostrar qué
-- productos pertenecen a cada casa — nunca escribe en productos.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS casas_comerciales (
    id              SERIAL PRIMARY KEY,
    nombre          VARCHAR(150) NOT NULL UNIQUE,
    alias           TEXT[] NOT NULL DEFAULT '{}',  -- variantes de escritura (planillas) para emparejar productos del inventario
    contacto        VARCHAR(150),
    telefono        VARCHAR(50),
    email           VARCHAR(150),
    direccion       VARCHAR(255),
    observaciones   TEXT,
    activo          BOOLEAN NOT NULL DEFAULT true,
    origen          VARCHAR(20) NOT NULL DEFAULT 'manual',  -- 'excel' | 'manual'
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_casas_comerciales_activo ON casas_comerciales(activo);

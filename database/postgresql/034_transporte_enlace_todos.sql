-- ═══════════════════════════════════════════════════════════════════════════════
-- Migración 034: enlace para ver el PDF con todos los carnets vigentes
-- ═══════════════════════════════════════════════════════════════════════════════
-- Un enlace público (sin iniciar sesión) para el cliente, la garita o la balanza.
-- Solo uno está activo: al cambiarlo, el anterior deja de funcionar.
-- Solo crea la tabla: no toca ningún dato existente.

CREATE TABLE IF NOT EXISTS transporte_enlaces (
    id SERIAL PRIMARY KEY,
    token VARCHAR(64) NOT NULL UNIQUE,         -- no adivinable
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_por VARCHAR(120),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    revocado_en TIMESTAMPTZ
);

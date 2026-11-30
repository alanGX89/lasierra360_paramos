-- ═══════════════════════════════════════════════════════════════════════════════
-- Migración 039: vales de combustible anulados en el talonario
-- ═══════════════════════════════════════════════════════════════════════════════
-- Un vale que se anuló en papel (mal llenado, roto, cancelado) nunca entregó
-- combustible: no es un movimiento, pero su número no debe quedar como "faltante"
-- ni volver a usarse. Distinto de anular un movimiento ya registrado (035).
-- Solo crea una tabla nueva: no toca ningún dato existente.

CREATE TABLE IF NOT EXISTS combustible_vales_anulados (
    id SERIAL PRIMARY KEY,
    combustible VARCHAR(10) NOT NULL CHECK (combustible IN ('diesel', 'gasolina')),
    numero_vale INTEGER NOT NULL CHECK (numero_vale > 0),
    fecha DATE NOT NULL,                         -- cuándo se anuló el vale
    motivo TEXT NOT NULL,
    registrado_por VARCHAR(120),
    origen VARCHAR(20) NOT NULL DEFAULT 'sistema',   -- sistema | excel
    -- Si se registró por error, se quita con motivo (no se borra)
    quitado BOOLEAN NOT NULL DEFAULT FALSE,
    motivo_quitado TEXT,
    quitado_por VARCHAR(120),
    quitado_en TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_combustible_vale_anulado ON combustible_vales_anulados (combustible, numero_vale) WHERE NOT quitado;
CREATE INDEX IF NOT EXISTS ix_combustible_vale_anulado_fecha ON combustible_vales_anulados (combustible, fecha);

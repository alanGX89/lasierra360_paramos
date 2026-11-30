-- ═══════════════════════════════════════════════════════════════════════════════
-- Migración 037: Orden de Carga — uso propio (semilla o industria), peso líquido
--                y registro de las correcciones a órdenes ya confirmadas
-- ═══════════════════════════════════════════════════════════════════════════════
-- Solo agrega columnas y una tabla nueva: no cambia ningún dato existente.

-- Para qué es el uso propio: semilla o industria
ALTER TABLE ordenes_carga ADD COLUMN IF NOT EXISTS uso_propio_destino VARCHAR(10);
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_oc_uso_propio_destino') THEN
        ALTER TABLE ordenes_carga ADD CONSTRAINT ck_oc_uso_propio_destino CHECK (uso_propio_destino IN ('semilla', 'industria'));
    END IF;
END $$;

-- Peso líquido en la industria: el neto menos los descuentos por humedad e impurezas (lo que se paga)
ALTER TABLE ordenes_carga ADD COLUMN IF NOT EXISTS peso_liquido_industria NUMERIC(12, 2);

-- Cada corrección a una orden ya confirmada: quién, cuándo, por qué y qué cambió (antes → después)
CREATE TABLE IF NOT EXISTS ordenes_carga_cambios (
    id SERIAL PRIMARY KEY,
    orden_id INTEGER NOT NULL REFERENCES ordenes_carga (id),
    usuario VARCHAR(120),
    motivo TEXT NOT NULL,
    cambios JSONB NOT NULL,                    -- { campo: [antes, después] }
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_oc_cambios_orden ON ordenes_carga_cambios (orden_id);

-- Registro de quién edita una compra de víveres (ya existe creado_por/created_at).
ALTER TABLE comedor_movimientos ADD COLUMN IF NOT EXISTS editado_por VARCHAR(120);
ALTER TABLE comedor_movimientos ADD COLUMN IF NOT EXISTS editado_en TIMESTAMPTZ;

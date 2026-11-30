-- Sección del equipo, independiente de su ubicación física.
ALTER TABLE inv_gral_items ADD COLUMN IF NOT EXISTS seccion VARCHAR(100);

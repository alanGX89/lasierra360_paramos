-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 009: Mejoras a tablas de Mapas de Lotes
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Agrega columnas faltantes a lotes_mapa y crea el proyecto cartográfico inicial
--

-- ─── Columnas adicionales en lotes_mapa ──────────────────────────────────────
ALTER TABLE lotes_mapa
    ADD COLUMN IF NOT EXISTS grosor      INTEGER DEFAULT 2,
    ADD COLUMN IF NOT EXISTS metadatos   JSONB DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- Trigger para actualizar updated_at en lotes_mapa
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'update_lotes_mapa_updated_at'
    ) THEN
        CREATE TRIGGER update_lotes_mapa_updated_at
            BEFORE UPDATE ON lotes_mapa
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;

-- ─── Proyecto cartográfico inicial ───────────────────────────────────────────
-- Inserta el proyecto base (id=1) si no existe todavía
INSERT INTO proyectos_mapa (id, nombre, descripcion, archivo_svg, activo)
VALUES (
    1,
    'Finca La Sierra',
    'Proyecto cartográfico principal — lotes de producción',
    'finca-la-sierra.svg',
    true
)
ON CONFLICT (id) DO NOTHING;

-- Ajustar la secuencia del serial para que el próximo INSERT no colisione
SELECT setval('proyectos_mapa_id_seq', GREATEST((SELECT MAX(id) FROM proyectos_mapa), 1));

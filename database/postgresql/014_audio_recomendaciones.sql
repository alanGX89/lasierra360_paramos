-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN 014: Nota de voz en Recomendaciones (evaluación fitosanitaria)
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- La app móvil graba una nota de voz local (sin internet) y la sube al
-- sincronizar. El backend la guarda como archivo y, si hay una API key de
-- transcripción configurada, la transcribe en segundo plano.
--

ALTER TABLE evaluaciones_fitosanitarias
    ADD COLUMN IF NOT EXISTS audio_recomendaciones_url VARCHAR(300),
    ADD COLUMN IF NOT EXISTS audio_transcripcion TEXT,
    ADD COLUMN IF NOT EXISTS audio_transcrito_en TIMESTAMPTZ;

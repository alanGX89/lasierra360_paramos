-- ═══════════════════════════════════════════════════════════════════════════════
-- 025 — PERFIL DE USUARIO + BUZÓN DE SUGERENCIAS
-- Aditiva e idempotente. La consume la app móvil (módulo Configuración).
--
-- fecha_nacimiento ya existe en usuarios y se reutiliza.
-- local_uuid da idempotencia: el móvil reintenta y no debe duplicar.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS nombres      VARCHAR(100),
    ADD COLUMN IF NOT EXISTS apellidos    VARCHAR(100),
    ADD COLUMN IF NOT EXISTS tipo_sangre  VARCHAR(3),
    ADD COLUMN IF NOT EXISTS profesion    VARCHAR(100),
    ADD COLUMN IF NOT EXISTS especialidad VARCHAR(100),
    ADD COLUMN IF NOT EXISTS foto_url     VARCHAR(300);

CREATE TABLE IF NOT EXISTS sugerencias_usuarios (
    id             SERIAL PRIMARY KEY,
    local_uuid     VARCHAR(36) UNIQUE NOT NULL,
    usuario_id     INTEGER NOT NULL REFERENCES usuarios(id),
    tipo           VARCHAR(20) NOT NULL,
    asunto         VARCHAR(120) NOT NULL,
    mensaje        TEXT NOT NULL,
    estado         VARCHAR(20) NOT NULL DEFAULT 'enviado',
    respuesta      TEXT,
    respondido_por INTEGER REFERENCES usuarios(id),
    respondido_en  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT chk_sugerencia_tipo   CHECK (tipo IN ('comentario', 'sugerencia', 'reclamo')),
    CONSTRAINT chk_sugerencia_estado CHECK (estado IN ('enviado', 'leido', 'respondido'))
);

CREATE INDEX IF NOT EXISTS idx_sugerencias_usuario ON sugerencias_usuarios(usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sugerencias_estado  ON sugerencias_usuarios(estado, created_at DESC);

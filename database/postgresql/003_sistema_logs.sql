-- ============================================================================
-- MIGRACION 003: Sistema de Logs y Sesiones
-- ERP LaSierra360
-- Fecha: 2026-02-09
-- Descripcion: Tablas para logs del sistema y control de sesiones
-- ============================================================================

-- ============================================================================
-- TABLA: sistema_logs
-- Registro de acciones, errores y auditoria del sistema
-- ============================================================================
CREATE TABLE IF NOT EXISTS sistema_logs (
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(50) NOT NULL,
    nivel VARCHAR(20) NOT NULL DEFAULT 'info',
    usuario_id INTEGER REFERENCES usuarios(id),
    usuario_nombre VARCHAR(100),
    accion VARCHAR(100) NOT NULL,
    modulo VARCHAR(50),
    entidad VARCHAR(50),
    entidad_id INTEGER,
    descripcion TEXT,
    datos_anteriores TEXT,
    datos_nuevos TEXT,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices para busquedas frecuentes
CREATE INDEX IF NOT EXISTS idx_logs_tipo ON sistema_logs(tipo);
CREATE INDEX IF NOT EXISTS idx_logs_nivel ON sistema_logs(nivel);
CREATE INDEX IF NOT EXISTS idx_logs_usuario ON sistema_logs(usuario_id);
CREATE INDEX IF NOT EXISTS idx_logs_fecha ON sistema_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_modulo ON sistema_logs(modulo);

COMMENT ON TABLE sistema_logs IS 'Logs del sistema para auditoria y monitoreo';

-- ============================================================================
-- TABLA: sesiones_usuario
-- Control de sesiones activas de usuarios
-- ============================================================================
CREATE TABLE IF NOT EXISTS sesiones_usuario (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
    token_hash VARCHAR(255),
    ip_address VARCHAR(45),
    user_agent TEXT,
    inicio_sesion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    ultimo_acceso TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    fin_sesion TIMESTAMP WITH TIME ZONE,
    activa BOOLEAN DEFAULT TRUE
);

-- Indices
CREATE INDEX IF NOT EXISTS idx_sesiones_usuario ON sesiones_usuario(usuario_id);
CREATE INDEX IF NOT EXISTS idx_sesiones_activa ON sesiones_usuario(activa) WHERE activa = TRUE;

COMMENT ON TABLE sesiones_usuario IS 'Control de sesiones activas de usuarios';

-- ============================================================================
-- FIN DE MIGRACION 003
-- ============================================================================
SELECT 'Migracion 003: sistema_logs y sesiones_usuario creadas' AS resultado;

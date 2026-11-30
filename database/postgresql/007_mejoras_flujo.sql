-- ═══════════════════════════════════════════════════════════════════════════════
-- MIGRACION 007: MEJORAS AL FLUJO ERP
-- ERP LaSierra360 - PostgreSQL
-- ═══════════════════════════════════════════════════════════════════════════════
-- Cambios:
--   1. Campo comentario_tecnico en devoluciones (para casos excepcionales)
--   2. Campos comentario_ricardo y aprobado_por_gerente en descargos_agroquimicos
--   3. Nuevo valor 'pendiente_aprobacion' en ENUM estado_descargo
--   4. Campo sin_devolucion en descargos_agroquimicos (para indicar que no hay DEV)
-- 
-- NOTA: notas_salida_items.observaciones ya existe en el schema original (001)
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. Agregar comentario del técnico en devoluciones
--    Para que Franklin pueda explicar factores externos (lluvia, etc.)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'devoluciones' AND column_name = 'comentario_tecnico'
    ) THEN
        ALTER TABLE devoluciones ADD COLUMN comentario_tecnico TEXT;
        COMMENT ON COLUMN devoluciones.comentario_tecnico IS 'Comentario del técnico sobre factores externos (lluvia, plagas, etc.)';
    END IF;
END $$;

-- 2. Agregar nuevo valor al ENUM estado_descargo: 'pendiente_aprobacion'
--    Para que Ricardo pueda aprobar el descargo completo
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum 
        WHERE enumlabel = 'pendiente_aprobacion' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'estado_descargo')
    ) THEN
        ALTER TYPE estado_descargo ADD VALUE 'pendiente_aprobacion' AFTER 'registrado';
    END IF;
END $$;

-- 3. Agregar campos de aprobación del gerente en descargos
DO $$
BEGIN
    -- Comentario de Ricardo al revisar el flujo completo
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'descargos_agroquimicos' AND column_name = 'comentario_gerente'
    ) THEN
        ALTER TABLE descargos_agroquimicos ADD COLUMN comentario_gerente TEXT;
        COMMENT ON COLUMN descargos_agroquimicos.comentario_gerente IS 'Comentarios de Ricardo al revisar el flujo completo';
    END IF;

    -- Quien aprobó el descargo (gerente)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'descargos_agroquimicos' AND column_name = 'aprobado_por_gerente'
    ) THEN
        ALTER TABLE descargos_agroquimicos ADD COLUMN aprobado_por_gerente VARCHAR(100);
    END IF;

    -- ID del gerente que aprobó
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'descargos_agroquimicos' AND column_name = 'aprobado_por_gerente_id'
    ) THEN
        ALTER TABLE descargos_agroquimicos ADD COLUMN aprobado_por_gerente_id INTEGER REFERENCES usuarios(id);
    END IF;

    -- Fecha de aprobación del gerente
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'descargos_agroquimicos' AND column_name = 'fecha_aprobacion_gerente'
    ) THEN
        ALTER TABLE descargos_agroquimicos ADD COLUMN fecha_aprobacion_gerente TIMESTAMP WITH TIME ZONE;
    END IF;

    -- Flag para indicar que no hay devolución
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'descargos_agroquimicos' AND column_name = 'sin_devolucion'
    ) THEN
        ALTER TABLE descargos_agroquimicos ADD COLUMN sin_devolucion BOOLEAN DEFAULT FALSE;
        COMMENT ON COLUMN descargos_agroquimicos.sin_devolucion IS 'True si Franklin reportó que no tiene productos sobrantes';
    END IF;
END $$;

-- Verificacion final
SELECT 'Migración 007 completada exitosamente' AS resultado;

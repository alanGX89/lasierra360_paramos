/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * INICIALIZADOR DEL SISTEMA MODULAR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Inicializa y conecta todos los componentes del sistema modular:
 * - Repositorios (PostgreSQL)
 * - Servicios
 * - Controladores
 * - Rutas
 *
 * Modulos:
 * - Usuarios y Autenticacion
 * - Ordenes de Aplicacion (OA)
 * - Notas de Salida (NS)
 * - Devoluciones (DEV)
 * - Descargos de Agroquimicos (DA)
 * - Inventario (Productos)
 *
 * Uso:
 *   const { initializeModularSystem, initializeDefaultUsers } = require('./init');
 *   const { services, controllers, setupRoutes } = await initializeModularSystem();
 *   setupRoutes(app);
 *
 * @version 3.0.0 - PostgreSQL
 * @date 2026-01-29
 */

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORTACIONES
// ═══════════════════════════════════════════════════════════════════════════════

// Logger
const logger = require('./config/logger');

// Conexion a PostgreSQL
const db = require('./config/database');

// Repositorios
const UsuarioRepository = require('./repositories/UsuarioRepository');
const OrdenAplicacionRepository = require('./repositories/OrdenAplicacionRepository');
const ProductoRepository = require('./repositories/ProductoRepository');
const NotaSalidaRepository = require('./repositories/NotaSalidaRepository');
const DevolucionRepository = require('./repositories/DevolucionRepository');
const DescargoRepository = require('./repositories/DescargoRepository');
const CargaInventarioRepository = require('./repositories/CargaInventarioRepository');
const ReporteTractorRepository = require('./repositories/ReporteTractorRepository');
const TractorRepository = require('./repositories/TractorRepository');
const FallaRecurrenteRepository = require('./repositories/FallaRecurrenteRepository');
const PrecipitacionRepository = require('./repositories/PrecipitacionRepository');

// Servicios
const UsuarioService = require('./services/UsuarioService');
const OrdenAplicacionService = require('./services/OrdenAplicacionService');
const ProductoService = require('./services/ProductoService');
const NotaSalidaService = require('./services/NotaSalidaService');
const DevolucionService = require('./services/DevolucionService');
const DescargoService = require('./services/DescargoService');
const ReporteTractorService = require('./services/ReporteTractorService');
const TractorService = require('./services/TractorService');
const FallaRecurrenteService = require('./services/FallaRecurrenteService');
const SentinelHubService = require('./services/SentinelHubService');
const PrecipitacionService = require('./services/PrecipitacionService');

// Controladores
const AuthController = require('./controllers/AuthController');
const UsuarioController = require('./controllers/UsuarioController');
const OrdenAplicacionController = require('./controllers/OrdenAplicacionController');
const ProductoController = require('./controllers/ProductoController');
const NotaSalidaController = require('./controllers/NotaSalidaController');
const DevolucionController = require('./controllers/DevolucionController');
const DescargoController = require('./controllers/DescargoController');
const ReporteTractorController = require('./controllers/ReporteTractorController');
const TractorController = require('./controllers/TractorController');
const FallaRecurrenteController = require('./controllers/FallaRecurrenteController');
const NotificacionPushController = require('./controllers/NotificacionPushController');
const SentinelController = require('./controllers/SentinelController');
const CalendarioController = require('./controllers/CalendarioController');
const CalendarioNotificador = require('./services/CalendarioNotificador');
const PdfController = require('./controllers/PdfController');
const PrecipitacionController = require('./controllers/PrecipitacionController');

// Rutas
const { setupRoutes } = require('./routes');

// ═══════════════════════════════════════════════════════════════════════════════
// AUTO-MIGRACIONES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ejecuta migraciones pendientes de forma idempotente
 */
async function runMigrations() {
    logger.info('Verificando migraciones pendientes...');
    try {
        // Migración 000: Columnas faltantes en usuarios (ci, fecha_nacimiento)
        // Necesarias para UsuarioRepository.crear() — ausentes en el schema inicial
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'usuarios' AND column_name = 'ci'
                ) THEN
                    ALTER TABLE usuarios ADD COLUMN ci VARCHAR(20);
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'usuarios' AND column_name = 'fecha_nacimiento'
                ) THEN
                    ALTER TABLE usuarios ADD COLUMN fecha_nacimiento DATE;
                END IF;
            END $$;
        `);

        // Migración 007: Mejoras al flujo ERP
        // Agregar comentario_tecnico a devoluciones
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'devoluciones' AND column_name = 'comentario_tecnico'
                ) THEN
                    ALTER TABLE devoluciones ADD COLUMN comentario_tecnico TEXT;
                END IF;
            END $$;
        `);

        // Agregar nuevo ENUM valor para descargos
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_enum 
                    WHERE enumlabel = 'pendiente_aprobacion' 
                    AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'estado_descargo')
                ) THEN
                    ALTER TYPE estado_descargo ADD VALUE 'pendiente_aprobacion' AFTER 'registrado';
                END IF;
            END $$;
        `);

        // Agregar campos de aprobación del gerente en descargos
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'descargos_agroquimicos' AND column_name = 'comentario_gerente'
                ) THEN
                    ALTER TABLE descargos_agroquimicos ADD COLUMN comentario_gerente TEXT;
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'descargos_agroquimicos' AND column_name = 'aprobado_por_gerente'
                ) THEN
                    ALTER TABLE descargos_agroquimicos ADD COLUMN aprobado_por_gerente VARCHAR(100);
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'descargos_agroquimicos' AND column_name = 'aprobado_por_gerente_id'
                ) THEN
                    ALTER TABLE descargos_agroquimicos ADD COLUMN aprobado_por_gerente_id INTEGER REFERENCES usuarios(id);
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'descargos_agroquimicos' AND column_name = 'fecha_aprobacion_gerente'
                ) THEN
                    ALTER TABLE descargos_agroquimicos ADD COLUMN fecha_aprobacion_gerente TIMESTAMP WITH TIME ZONE;
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'descargos_agroquimicos' AND column_name = 'sin_devolucion'
                ) THEN
                    ALTER TABLE descargos_agroquimicos ADD COLUMN sin_devolucion BOOLEAN DEFAULT FALSE;
                END IF;

                -- Migración: Vincular con Devolución
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'descargos_agroquimicos' AND column_name = 'devolucion_id'
                ) THEN
                    ALTER TABLE descargos_agroquimicos ADD COLUMN devolucion_id INTEGER REFERENCES devoluciones(id);
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_name = 'descargos_agroquimicos' AND column_name = 'numero_dev'
                ) THEN
                    ALTER TABLE descargos_agroquimicos ADD COLUMN numero_dev VARCHAR(50);
                END IF;
            END $$;
        `);

        // Migración 009: Campos agronómicos en lotes_mapa
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'lotes_mapa' AND column_name = 'metadatos'
                ) THEN
                    ALTER TABLE lotes_mapa ADD COLUMN metadatos JSONB DEFAULT '{}';
                END IF;
            END $$;
        `);
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'lotes_mapa' AND column_name = 'grosor'
                ) THEN
                    ALTER TABLE lotes_mapa ADD COLUMN grosor INTEGER DEFAULT 2;
                END IF;
            END $$;
        `);

        // Migración 010: Zona de lotes + FK en orden_lotes
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'lotes_mapa' AND column_name = 'zona'
                ) THEN
                    ALTER TABLE lotes_mapa ADD COLUMN zona VARCHAR(100) DEFAULT 'Sin zona';
                END IF;
            END $$;
        `);
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'orden_lotes' AND column_name = 'lote_mapa_id'
                ) THEN
                    ALTER TABLE orden_lotes ADD COLUMN lote_mapa_id INTEGER REFERENCES lotes_mapa(id);
                END IF;
            END $$;
        `);

        // Migración 011: Agregar rol 'comercial' al ENUM rol_usuario
        // Necesario para el usuario demo que se muestra a potenciales clientes
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_enum
                    WHERE enumlabel = 'comercial'
                    AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'rol_usuario')
                ) THEN
                    ALTER TYPE rol_usuario ADD VALUE 'comercial';
                END IF;
            END $$;
        `);

        // Migración 009: Columnas adicionales en lotes_mapa + proyecto cartográfico inicial
        await db.query(`
            ALTER TABLE lotes_mapa
                ADD COLUMN IF NOT EXISTS zona        VARCHAR(50) DEFAULT 'Sin zona',
                ADD COLUMN IF NOT EXISTS grosor      INTEGER DEFAULT 2,
                ADD COLUMN IF NOT EXISTS metadatos   JSONB DEFAULT '{}',
                ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
        `);

        // Migración 009b: geometria como JSONB puro — si existe como tipo heredado (GEOMETRY PostGIS)
        // la borramos y recreamos como JSONB para evitar que pg devuelva WKB hexadecimal.
        await db.query(`
            DO $$ BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'lotes_mapa' AND column_name = 'geometria'
                      AND data_type NOT IN ('jsonb', 'json')
                ) THEN
                    ALTER TABLE lotes_mapa DROP COLUMN geometria;
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'lotes_mapa' AND column_name = 'geometria'
                ) THEN
                    ALTER TABLE lotes_mapa ADD COLUMN geometria JSONB;
                END IF;
            END $$;
        `);

        // Migración 010: tipo_proceso en ordenes (siembra | fumigacion | cosecha)
        await db.query(`
            ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS tipo_proceso VARCHAR(20) DEFAULT 'fumigacion';
        `);

        // Migración 012: datos_proceso (JSONB) para configuración específica por tipo
        await db.query(`
            ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS datos_proceso JSONB DEFAULT '{}';
        `);

        // Migración 013: Roles encargado_agronomo y auxiliar_agronomo (conservados por compatibilidad)
        try {
            await db.query(`ALTER TYPE rol_usuario ADD VALUE IF NOT EXISTS 'encargado_agronomo'`);
        } catch (e) { logger.warn('Migración 013a (ignorada): ' + e.message); }
        try {
            await db.query(`ALTER TYPE rol_usuario ADD VALUE IF NOT EXISTS 'auxiliar_agronomo'`);
        } catch (e) { logger.warn('Migración 013b (ignorada): ' + e.message); }
        try {
            await db.query(`ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS auxiliar_id INTEGER REFERENCES usuarios(id)`);
        } catch (e) { logger.warn('Migración 013c (ignorada): ' + e.message); }
        try {
            await db.query(`ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS auxiliar_nombre VARCHAR(100)`);
        } catch (e) { logger.warn('Migración 013d (ignorada): ' + e.message); }

        // Migración 015: Nuevos roles unificados — tecnico_agronomo y administrador
        try {
            await db.query(`ALTER TYPE rol_usuario ADD VALUE IF NOT EXISTS 'tecnico_agronomo'`);
        } catch (e) { logger.warn('Migración 015a (ignorada): ' + e.message); }
        try {
            await db.query(`ALTER TYPE rol_usuario ADD VALUE IF NOT EXISTS 'administrador'`);
        } catch (e) { logger.warn('Migración 015b (ignorada): ' + e.message); }

        // Migración 016: Nuevo rol — contador
        try {
            await db.query(`ALTER TYPE rol_usuario ADD VALUE IF NOT EXISTS 'contador'`);
        } catch (e) { logger.warn('Migración 016a (ignorada): ' + e.message); }


        // Migrar usuarios existentes a los nuevos roles
        try {
            await db.query(`
                UPDATE usuarios SET rol = 'tecnico_agronomo'
                WHERE rol IN ('tecnico', 'encargado_agronomo')
            `);
            logger.info('Migración 015c: usuarios de campo migrados a tecnico_agronomo');
        } catch (e) { logger.warn('Migración 015c (ignorada): ' + e.message); }
        try {
            await db.query(`
                UPDATE usuarios SET rol = 'administrador'
                WHERE rol IN ('administrativa')
            `);
            logger.info('Migración 015d: usuarios administrativos migrados a administrador');
        } catch (e) { logger.warn('Migración 015d (ignorada): ' + e.message); }
        try {
            await db.query(`
                UPDATE usuarios SET rol = 'sysadmin'
                WHERE rol IN ('editor_mapa', 'comercial')
            `);
            logger.info('Migración 015e: roles editor_mapa y comercial migrados a sysadmin');
        } catch (e) { logger.warn('Migración 015e (ignorada): ' + e.message); }

        // Crear trigger updated_at para lotes_mapa si no existe
        await db.query(`
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_trigger WHERE tgname = 'update_lotes_mapa_updated_at'
                ) THEN
                    CREATE TRIGGER update_lotes_mapa_updated_at
                        BEFORE UPDATE ON lotes_mapa
                        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
                END IF;
            END $$;
        `);

        // Proyecto cartográfico inicial (id=1) — se crea solo si no existe
        await db.query(`
            INSERT INTO proyectos_mapa (id, nombre, descripcion, archivo_svg, activo)
            VALUES (1, 'Finca La Sierra', 'Proyecto cartográfico principal', 'finca-la-sierra.svg', true)
            ON CONFLICT (id) DO NOTHING;
        `);

        // Crear tabla de sesiones si no existe para connect-pg-simple
        await db.query(`
            CREATE TABLE IF NOT EXISTS "session" (
                "sid" varchar NOT NULL COLLATE "default",
                "sess" json NOT NULL,
                "expire" timestamp(6) NOT NULL
            )
            WITH (OIDS=FALSE);
            
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'session_pkey'
                ) THEN
                    ALTER TABLE "session" ADD CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE;
                END IF;
            END $$;

            CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
        `);

        // Migración 014: Tabla de registro de generaciones de PDF (append-only)
        await db.query(`
            CREATE TABLE IF NOT EXISTS pdf_generaciones (
                id               SERIAL PRIMARY KEY,
                tipo_documento   VARCHAR(10)  NOT NULL CHECK (tipo_documento IN ('OA','NS','DEV','DA')),
                documento_id     INTEGER      NOT NULL,
                numero_documento VARCHAR(60)  NOT NULL,
                hash_sha256      TEXT,
                snapshot_datos   JSONB,
                generacion_num   INTEGER      DEFAULT 1,
                numero_ejemplar  INTEGER      DEFAULT 1,
                id_ejemplar      VARCHAR(16),
                usuario_id       INTEGER      REFERENCES usuarios(id) ON DELETE SET NULL,
                usuario_nombre   VARCHAR(120),
                ip_address       VARCHAR(60),
                generado_en      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `);
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_pdf_gen_doc
                ON pdf_generaciones (tipo_documento, documento_id);
        `);
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_pdf_gen_numero
                ON pdf_generaciones (numero_documento);
        `);

        // Ejecutar migración 012 (Reestructura Inventario) desde archivo SQL
        try {
            const fs = require('fs');
            const path = require('path');
            const migrationSqlPath = path.join(__dirname, '../../database/postgresql/012_reestructura_inventario.sql');
            if (fs.existsSync(migrationSqlPath)) {
                logger.info('Ejecutando migración 012 (Reestructura Inventario) desde archivo SQL...');
                const sql = fs.readFileSync(migrationSqlPath, 'utf8');
                await db.query(sql);
                logger.info('Migración 012 aplicada con éxito');
            }
        } catch (e) {
            logger.warn('Error al aplicar la migración 012 (Reestructura Inventario): ' + e.message);
        }

        // Migración 013b: Tabla tareas_fitosanitarias
        try {
            await db.query(`
                CREATE TABLE IF NOT EXISTS tareas_fitosanitarias (
                    id               SERIAL PRIMARY KEY,
                    lote_id          INTEGER REFERENCES lotes_mapa(id),
                    lote_nombre      VARCHAR(100),
                    titulo           VARCHAR(200) NOT NULL,
                    descripcion      TEXT,
                    tipo             VARCHAR(50)  NOT NULL,
                    prioridad        VARCHAR(10)  NOT NULL DEFAULT 'media',
                    estado           VARCHAR(20)  NOT NULL DEFAULT 'pendiente',
                    fecha_asignacion DATE         NOT NULL DEFAULT CURRENT_DATE,
                    fecha_limite     DATE         NOT NULL,
                    asignado_por_id  INTEGER REFERENCES usuarios(id),
                    asignado_a_id    INTEGER REFERENCES usuarios(id),
                    evaluacion_id    INTEGER REFERENCES evaluaciones_fitosanitarias(id),
                    notas_cierre     TEXT,
                    created_at       TIMESTAMPTZ  DEFAULT NOW(),
                    updated_at       TIMESTAMPTZ  DEFAULT NOW()
                );
                CREATE INDEX IF NOT EXISTS idx_tareas_lote_id      ON tareas_fitosanitarias(lote_id);
                CREATE INDEX IF NOT EXISTS idx_tareas_asignado_a   ON tareas_fitosanitarias(asignado_a_id);
                CREATE INDEX IF NOT EXISTS idx_tareas_estado        ON tareas_fitosanitarias(estado);
                CREATE INDEX IF NOT EXISTS idx_tareas_fecha_limite  ON tareas_fitosanitarias(fecha_limite);
            `);
            logger.info('Migración 013b: tabla tareas_fitosanitarias lista');
        } catch (e) { logger.warn('Migración 013b (ignorada): ' + e.message); }

        // Migración 013c: Trigger updated_at para tareas_fitosanitarias
        try {
            await db.query(`
                CREATE OR REPLACE FUNCTION update_tareas_updated_at()
                RETURNS TRIGGER AS $$
                BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
                $$ LANGUAGE plpgsql;
            `);
            await db.query(`
                DO $$ BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_trigger WHERE tgname = 'trg_tareas_updated_at'
                    ) THEN
                        CREATE TRIGGER trg_tareas_updated_at
                            BEFORE UPDATE ON tareas_fitosanitarias
                            FOR EACH ROW EXECUTE FUNCTION update_tareas_updated_at();
                    END IF;
                END $$;
            `);
        } catch (e) { logger.warn('Migración 013c trigger (ignorada): ' + e.message); }

        // Migración 016: Tabla recorridos_fitosanitarios
        try {
            await db.query(`
                CREATE TABLE IF NOT EXISTS recorridos_fitosanitarios (
                    id             SERIAL PRIMARY KEY,
                    tarea_id       INTEGER REFERENCES tareas_fitosanitarias(id) ON DELETE SET NULL,
                    evaluacion_id  INTEGER REFERENCES evaluaciones_fitosanitarias(id) ON DELETE SET NULL,
                    usuario_id     INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
                    puntos         JSONB NOT NULL DEFAULT '[]',
                    waypoints      JSONB NOT NULL DEFAULT '[]',
                    iniciado_en    TIMESTAMPTZ,
                    finalizado_en  TIMESTAMPTZ,
                    created_at     TIMESTAMPTZ DEFAULT NOW()
                );
                CREATE INDEX IF NOT EXISTS idx_recorridos_tarea      ON recorridos_fitosanitarios(tarea_id);
                CREATE INDEX IF NOT EXISTS idx_recorridos_evaluacion  ON recorridos_fitosanitarios(evaluacion_id);
                CREATE INDEX IF NOT EXISTS idx_recorridos_usuario     ON recorridos_fitosanitarios(usuario_id);
            `);
            logger.info('Migración 016: tabla recorridos_fitosanitarios lista');
        } catch (e) { logger.warn('Migración 016 (ignorada): ' + e.message); }

        // Migración 017: Múltiples lotes y múltiples puntos GPS en tareas
        try {
            await db.query(`
                ALTER TABLE tareas_fitosanitarias
                    ADD COLUMN IF NOT EXISTS lotes_ids   JSONB DEFAULT '[]',
                    ADD COLUMN IF NOT EXISTS puntos_gps  JSONB DEFAULT '[]';
            `);
            logger.info('Migración 017: columnas lotes_ids y puntos_gps en tareas_fitosanitarias');
        } catch (e) { logger.warn('Migración 017 (ignorada): ' + e.message); }

        // Migración 018: Posiciones en tiempo real de auxiliares
        try {
            await db.query(`
                CREATE TABLE IF NOT EXISTS posiciones_auxiliares (
                    id          SERIAL PRIMARY KEY,
                    usuario_id  INTEGER UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
                    lat         DOUBLE PRECISION NOT NULL,
                    lng         DOUBLE PRECISION NOT NULL,
                    precision   DOUBLE PRECISION,
                    tarea_id    INTEGER REFERENCES tareas_fitosanitarias(id) ON DELETE SET NULL,
                    updated_at  TIMESTAMPTZ DEFAULT NOW()
                );
            `);
            logger.info('Migración 018: tabla posiciones_auxiliares creada');
        } catch (e) { logger.warn('Migración 018 (ignorada): ' + e.message); }

        // Migración 015f: Columnas GPS en tareas_fitosanitarias
        try {
            await db.query(`
                ALTER TABLE tareas_fitosanitarias
                    ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
                    ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
            `);
            logger.info('Migración 015f: columnas GPS en tareas_fitosanitarias');
        } catch (e) { logger.warn('Migración 015f (ignorada): ' + e.message); }

        // Migración 019: Tabla ordenes_carga (módulo Cosecha)
        try {
            await db.query(`
                CREATE TABLE IF NOT EXISTS ordenes_carga (
                    id                        SERIAL PRIMARY KEY,
                    nro_orden                 INTEGER,
                    estado                    VARCHAR(20) NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','completa')),
                    creado_por                INTEGER REFERENCES usuarios(id),
                    -- Identificación del despacho
                    fecha_despacho            DATE,
                    hora_despacho             TIME,
                    origen                    VARCHAR(100),
                    nro_camion                INTEGER,
                    -- Salida del producto (transporte)
                    transportadora            VARCHAR(150),
                    tipo_camion               VARCHAR(80),
                    placa                     VARCHAR(30),
                    nombre_chofer             VARCHAR(150),
                    ci_chofer                 VARCHAR(30),
                    tel_chofer                VARCHAR(30),
                    codigo_precinto           VARCHAR(60),
                    -- Detalle de la carga
                    cultivo                   VARCHAR(100),
                    lotes_cosechados          TEXT,
                    ha_cosechadas             NUMERIC(8,2),
                    pct_llenado               NUMERIC(5,1),
                    peso_tara_campo           NUMERIC(12,2),
                    humedad                   NUMERIC(5,2),
                    peso_neto_campo           NUMERIC(12,2),
                    impurezas                 NUMERIC(5,2),
                    uso_propio_tn             NUMERIC(10,3),
                    -- Destino
                    silo_destino              VARCHAR(150),
                    cliente                   VARCHAR(150),
                    nombre_propietario        VARCHAR(150),
                    codigo_propietario        VARCHAR(60),
                    nota                      TEXT,
                    -- Bloque Mayerly: Balanza planchada
                    fecha_balanza             DATE,
                    hora_balanza              TIME,
                    peso_tara_balanza         NUMERIC(12,2),
                    peso_bruto_balanza        NUMERIC(12,2),
                    peso_neto_balanza         NUMERIC(12,2),
                    -- Bloque Mayerly: Guía de recepción industria
                    fecha_recepcion_industria DATE,
                    hora_llegada_industria    TIME,
                    nro_guia_recepcion        VARCHAR(60),
                    peso_bruto_industria      NUMERIC(12,2),
                    peso_neto_industria       NUMERIC(12,2),
                    -- Auditoría
                    fecha_creacion            TIMESTAMP DEFAULT NOW(),
                    fecha_modificacion        TIMESTAMP DEFAULT NOW()
                )
            `);
            await db.query(`CREATE INDEX IF NOT EXISTS idx_oc_estado ON ordenes_carga(estado)`);
            await db.query(`CREATE INDEX IF NOT EXISTS idx_oc_fecha  ON ordenes_carga(fecha_despacho)`);
            logger.info('Migración 019: tabla ordenes_carga (cosecha) lista');
        } catch (e) { logger.warn('Migración 019 (ignorada): ' + e.message); }

        // Migración 023: área y trazos pintados por producto del descargo. Producción no la tenía
        // (se creó solo con estas migraciones) y el descargo fallaba al guardar.
        try {
            const sql023 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/023_descargo_pintado_mapa.sql'), 'utf8');
            await db.query(sql023);
            logger.info('Migración 023: columnas del pintado del descargo listas');
        } catch (e) { logger.warn('Migración 023 (ignorada): ' + e.message); }

        // Migración 027: revisión del descargo por Mayerly (OK o devolución con motivo)
        try {
            const sql027 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/027_revision_descargo_mayerly.sql'), 'utf8');
            await db.query(sql027);
            logger.info('Migración 027: columnas de revisión del descargo listas');
        } catch (e) { logger.warn('Migración 027 (ignorada): ' + e.message); }

        // Migración 028: lotes de ingreso sin fecha de vencimiento (inventario inicial del Excel)
        try {
            const sql028 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/028_lotes_sin_vencimiento.sql'), 'utf8');
            await db.query(sql028);
            logger.info('Migración 028: lotes_ingreso admite vencimiento vacío');
        } catch (e) { logger.warn('Migración 028 (ignorada): ' + e.message); }

        // Migración 029: mapa de aplicación del descargo (recetas, áreas, ha por lote)
        try {
            const sql029 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/029_descargo_mapa_aplicacion.sql'), 'utf8');
            await db.query(sql029);
            logger.info('Migración 029: columna mapa_aplicacion en descargos lista');
        } catch (e) { logger.warn('Migración 029 (ignorada): ' + e.message); }

        // Migración 030: choferes por máquina (propia o alquilada)
        try {
            const sql030 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/030_tractores_choferes.sql'), 'utf8');
            await db.query(sql030);
            logger.info('Migración 030: choferes por máquina listos');
        } catch (e) { logger.warn('Migración 030 (ignorada): ' + e.message); }

        // Migración 031: inventario general (equipos, herramientas, bienes) con fotos
        try {
            const sql031 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/031_inventario_general.sql'), 'utf8');
            await db.query(sql031);
            logger.info('Migración 031: inventario general listo');
        } catch (e) { logger.warn('Migración 031 (ignorada): ' + e.message); }

        // Migración 032: borradores de OA con número provisional (no ocupan el correlativo)
        try {
            const sql032 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/032_borradores_sin_correlativo.sql'), 'utf8');
            const r032 = await db.query(sql032);
            logger.info(`Migración 032: borradores con número provisional (${r032.rowCount || 0} actualizados)`);
        } catch (e) { logger.warn('Migración 032 (ignorada): ' + e.message); }

        // Migración 033: transporte autorizado para la cosecha (empresas, camiones, choferes, carnets)
        try {
            const sql033 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/033_transporte_autorizado.sql'), 'utf8');
            await db.query(sql033);
            logger.info('Migración 033: transporte autorizado listo');
        } catch (e) { logger.warn('Migración 033 (ignorada): ' + e.message); }

        // Migración 034: enlace público con el PDF de todos los carnets vigentes
        try {
            const sql034 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/034_transporte_enlace_todos.sql'), 'utf8');
            await db.query(sql034);
            logger.info('Migración 034: enlace de todos los carnets listo');
        } catch (e) { logger.warn('Migración 034 (ignorada): ' + e.message); }

        // Migración 035: control de combustible (diésel y gasolina)
        try {
            const sql035 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/035_combustible.sql'), 'utf8');
            await db.query(sql035);
            logger.info('Migración 035: combustible listo');
        } catch (e) { logger.warn('Migración 035 (ignorada): ' + e.message); }

        // Migración 036: Personal y Comedor (raciones y víveres)
        try {
            const sql036 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/036_comedor.sql'), 'utf8');
            await db.query(sql036);
            logger.info('Migración 036: comedor listo');
        } catch (e) { logger.warn('Migración 036 (ignorada): ' + e.message); }

        // Migración 037: Orden de Carga — uso propio (semilla/industria), peso líquido y registro de correcciones
        try {
            const sql037 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/037_ordenes_carga_edicion.sql'), 'utf8');
            await db.query(sql037);
            logger.info('Migración 037: orden de carga con peso líquido y correcciones listo');
        } catch (e) { logger.warn('Migración 037 (ignorada): ' + e.message); }

        // Migración 038: Producción — planificación, preparación del área y siembra (RV.PPRO.01/02/04)
        try {
            const sql038 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/038_produccion_campania.sql'), 'utf8');
            await db.query(sql038);
            logger.info('Migración 038: planificación, preparación del área y siembra listo');
        } catch (e) { logger.warn('Migración 038 (ignorada): ' + e.message); }

        // Migración 039: vales de combustible anulados en el talonario
        try {
            const sql039 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/039_combustible_vales_anulados.sql'), 'utf8');
            await db.query(sql039);
            logger.info('Migración 039: vales de combustible anulados listo');
        } catch (e) { logger.warn('Migración 039 (ignorada): ' + e.message); }

        // Solo agrega una tabla independiente para bocetos, sin cambiar mapas ni datos operativos.
        try {
            const sql040 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/040_plan_bocetos.sql'), 'utf8');
            await db.query(sql040);
            logger.info('Migración 040: bocetos de planificación listos');
        } catch (e) { logger.warn('Migración 040 (ignorada): ' + e.message); }

        // Migración 041: historial de cambios por lote del Programa Maestro (con motivo)
        try {
            const sql041 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/041_plan_lotes_historial.sql'), 'utf8');
            await db.query(sql041);
            logger.info('Migración 041: historial de cambios del plan listo');
        } catch (e) { logger.warn('Migración 041 (ignorada): ' + e.message); }

        // Migración 042: superficies oficiales por lote, según los planos de noviembre de 2026.
        // Solo actualiza el área cartográfica; conserva geometrías, relaciones e historial operativo.
        if (!require('./config/deployment').mapsOnly) try {
            const sql042 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/042_areas_reales_lotes.sql'), 'utf8');
            const resultado042 = await db.query(sql042);
            const resumen042 = resultado042.rows?.[0];
            if (resumen042?.no_encontrados?.length) {
                logger.warn(resumen042, 'Migración 042: faltan nombres de lotes por encontrar en los mapas');
            } else {
                logger.info(resumen042, 'Migración 042: áreas reales de lotes aplicadas');
            }
        } catch (e) { logger.warn('Migración 042 (ignorada): ' + e.message); }

        // Migración 043: catálogo editable de propiedades del inventario general (antes era un enum fijo propio/tercero)
        try {
            const sql043 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/043_inv_gral_propiedades.sql'), 'utf8');
            await db.query(sql043);
            logger.info('Migración 043: propiedades del inventario general listas');
        } catch (e) { logger.warn('Migración 043 (ignorada): ' + e.message); }

        // Migración 044: código de activo fijo del inventario general (manual, independiente del código progresivo)
        try {
            const sql044 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/044_inv_gral_codigo_activo_fijo.sql'), 'utf8');
            await db.query(sql044);
            logger.info('Migración 044: código de activo fijo listo');
        } catch (e) { logger.warn('Migración 044 (ignorada): ' + e.message); }

        // Migración 045: N° en el inventario en papel, compactado 1..N por propiedad (sin huecos entre los activos)
        try {
            const sql045 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/045_inv_gral_numero_origen_compacto.sql'), 'utf8');
            const r045 = await db.query(sql045);
            logger.info({ renumerados: r045.rowCount }, 'Migración 045: numeración del inventario en papel compactada');
        } catch (e) { logger.warn('Migración 045 (ignorada): ' + e.message); }

        // Migración 046: categorías del inventario general alineadas a cuentas contables + ficha técnica (Características, Función)
        try {
            const sql046 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/046_inv_gral_categorias_ficha_tecnica.sql'), 'utf8');
            await db.query(sql046);
            logger.info('Migración 046: categorías contables y ficha técnica del inventario general listas');
        } catch (e) { logger.warn('Migración 046 (ignorada): ' + e.message); }

        // Migración 047: fabricante y dimensiones (peso, altura, ancho, largo) del inventario general
        try {
            const sql047 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/047_inv_gral_fabricante_dimensiones.sql'), 'utf8');
            await db.query(sql047);
            logger.info('Migración 047: fabricante y dimensiones del inventario general listos');
        } catch (e) { logger.warn('Migración 047 (ignorada): ' + e.message); }

        // Migración 048: sección del equipo en inventario general
        try {
            const sql048 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/048_inv_gral_seccion.sql'), 'utf8');
            await db.query(sql048);
            logger.info('Migración 048: sección del inventario general lista');
        } catch (e) { logger.warn('Migración 048 (ignorada): ' + e.message); }

        // Migración 049: retirar categorías vacías de combustible, energía y cocina
        try {
            const sql049 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/049_inv_gral_retirar_categorias.sql'), 'utf8');
            await db.query(sql049);
            logger.info('Migración 049: categorías vacías retiradas del inventario general');
        } catch (e) { logger.warn('Migración 049 (ignorada): ' + e.message); }

        // Migración 050: quién edita una compra de víveres (comedor)
        try {
            const sql050 = require('fs').readFileSync(
                require('path').join(__dirname, '../../database/postgresql/050_comedor_movimientos_editado.sql'), 'utf8');
            await db.query(sql050);
            logger.info('Migración 050: edición de compras de víveres lista');
        } catch (e) { logger.warn('Migración 050 (ignorada): ' + e.message); }

        logger.info('Migraciones aplicadas correctamente');
    } catch (error) {
        logger.warn({ err: error }, 'Error en migraciones (no crítico)');
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// INICIALIZACION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Inicializa el sistema modular completo
 * @returns {Promise<Object>} { repositories, services, controllers, setupRoutes }
 */
async function initializeModularSystem() {
    logger.info('Inicializando sistema modular ERP LaSierra360...');

    // Verificar conexion a PostgreSQL
    const connected = await db.testConnection();
    if (!connected) {
        throw new Error('No se pudo conectar a PostgreSQL');
    }

    // Ejecutar migraciones pendientes
    await runMigrations();

    // ═══════════════════════════════════════════════════════════════════════════
    // CAPA DE REPOSITORIOS (Acceso a datos - PostgreSQL)
    // ═══════════════════════════════════════════════════════════════════════════
    logger.info('[1/3] Inicializando repositorios...');

    // Los repositorios ya no necesitan db y saveDatabase
    // Usan el modulo centralizado de conexion
    const usuarioRepository = new UsuarioRepository();
    const ordenRepository = new OrdenAplicacionRepository();
    const productoRepository = new ProductoRepository();
    const nsRepository = new NotaSalidaRepository();
    const devRepository = new DevolucionRepository();
    const daRepository = new DescargoRepository();
    const cargaInventarioRepository = new CargaInventarioRepository();
    const reporteTractorRepository = new ReporteTractorRepository();
    const tractorRepository = new TractorRepository();
    const fallaRecurrenteRepository = new FallaRecurrenteRepository();
    const precipitacionRepository = new PrecipitacionRepository();

    const repositories = {
        usuarioRepository,
        ordenRepository,
        productoRepository,
        nsRepository,
        devRepository,
        daRepository,
        cargaInventarioRepository,
        reporteTractorRepository,
        tractorRepository,
        fallaRecurrenteRepository,
        precipitacionRepository
    };

    logger.info('[1/3] Repositorios inicializados (PostgreSQL)');

    // ═══════════════════════════════════════════════════════════════════════════
    // CAPA DE SERVICIOS (Logica de negocio)
    // ═══════════════════════════════════════════════════════════════════════════
    logger.info('[2/3] Inicializando servicios...');

    const usuarioService = new UsuarioService(usuarioRepository);
    const productoService = new ProductoService(productoRepository, cargaInventarioRepository);
    const ordenService = new OrdenAplicacionService(ordenRepository, productoRepository);
    const nsService = new NotaSalidaService(nsRepository, ordenRepository, productoRepository);
    const devService = new DevolucionService(devRepository, nsRepository, productoRepository);
    const daService = new DescargoService(daRepository, ordenRepository, nsRepository, devRepository, productoRepository);
    const reporteTractorService = new ReporteTractorService(reporteTractorRepository, tractorRepository);
    const tractorService = new TractorService(tractorRepository);
    const fallaRecurrenteService = new FallaRecurrenteService(fallaRecurrenteRepository);
    const sentinelService = new SentinelHubService();
    const precipitacionService = new PrecipitacionService(precipitacionRepository);

    const services = {
        usuarioService,
        ordenService,
        productoService,
        nsService,
        devService,
        daService,
        reporteTractorService,
        tractorService,
        fallaRecurrenteService,
        sentinelService,
        precipitacionService
    };

    logger.info('[2/3] Servicios inicializados');

    // ═══════════════════════════════════════════════════════════════════════════
    // CAPA DE CONTROLADORES (Manejo de peticiones HTTP)
    // ═══════════════════════════════════════════════════════════════════════════
    logger.info('[3/3] Inicializando controladores...');

    const authController = new AuthController(usuarioService);
    const usuarioController = new UsuarioController(usuarioService);
    const ordenController = new OrdenAplicacionController(ordenService);
    const productoController = new ProductoController(productoService);
    const nsController = new NotaSalidaController(nsService);
    const devController = new DevolucionController(devService);
    const daController = new DescargoController(daService);
    const reporteTractorController = new ReporteTractorController(reporteTractorService);
    const tractorController = new TractorController(tractorService);
    const fallaRecurrenteController = new FallaRecurrenteController(fallaRecurrenteService);
    const precipitacionController = new PrecipitacionController(precipitacionService);

    // Requiere NotificacionPushService, que es un singleton exportado
    const NotificacionPushService = require('./services/NotificacionPushService');
    const notificacionPushController = new NotificacionPushController(NotificacionPushService);
    const sentinelController = new SentinelController(sentinelService);

    // Calendario Agrícola + Notificador de cosechas
    const calendarioController = new CalendarioController();
    const calendarioNotificador = new CalendarioNotificador(NotificacionPushService);
    calendarioController.setNotificador(calendarioNotificador);
    if (!require('./config/deployment').mapsOnly) calendarioNotificador.iniciar();

    // Capas de amenaza climática del INRA/SINACAR (inundación, sequía, helada,
    // granizo, CUMAT) — se descargan una vez y se refrescan solas cada mes,
    // ver src/backend/services/RiesgosInraService.js para el porqué.
    const RiesgosInraService = require('./services/RiesgosInraService');
    new RiesgosInraService().iniciar();

    const pdfController = new PdfController(ordenService, nsService, devService, daService);

    const controllers = {
        authController,
        usuarioController,
        ordenController,
        productoController,
        nsController,
        devController,
        daController,
        reporteTractorController,
        tractorController,
        fallaRecurrenteController,
        notificacionPushController,
        sentinelController,
        calendarioController,
        pdfController,
        precipitacionController
    };

    logger.info('[3/3] Controladores inicializados — sistema listo');

    return {
        repositories,
        services,
        controllers,
        setupRoutes: (app) => setupRoutes(app, controllers)
    };
}

/**
 * Inicializa los usuarios por defecto del sistema
 * @param {UsuarioService} usuarioService - Servicio de usuarios
 */
async function initializeDefaultUsers(usuarioService) {
    return await usuarioService.inicializarUsuariosDefault();
}

/**
 * Cierra las conexiones del sistema
 */
async function closeSystem() {
    await db.closePool();
}

module.exports = {
    initializeModularSystem,
    initializeDefaultUsers,
    closeSystem
};

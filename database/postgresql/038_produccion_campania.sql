-- ═══════════════════════════════════════════════════════════════════════════════
-- 038 — PRODUCCIÓN: Planificación, Preparación del Área y Siembra
-- Procedimientos RV.PPRO.01 / 02 / 04 y formularios RV.FPRO.01.1 / 02.1 / 03.1
-- Aditiva e idempotente: solo crea tablas y agrega columnas. No toca datos de
-- otros módulos (inventarios, transporte, combustible, órdenes, mapas).
-- ═══════════════════════════════════════════════════════════════════════════════

-- ── 1. Variedades con su ciclo (para DDS y fecha estimada de cosecha) ────────
CREATE TABLE IF NOT EXISTS variedades (
    id          SERIAL PRIMARY KEY,
    cultivo     VARCHAR(50)  NOT NULL,
    nombre      VARCHAR(100) NOT NULL,
    ciclo_dias  INTEGER      NOT NULL DEFAULT 120,
    activo      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_variedades ON variedades (upper(cultivo), upper(nombre));

-- ── 2. Siembras: lo que pide el Control de Siembra (RV.FPRO.03.1) y RV.PPRO.04 ─
ALTER TABLE siembras
    ADD COLUMN IF NOT EXISTS uso                  VARCHAR(20),      -- grano | semilla
    ADD COLUMN IF NOT EXISTS area_habilitada      NUMERIC(10,2),    -- lo que liberó la preparación
    ADD COLUMN IF NOT EXISTS fecha_siembra_final  DATE,             -- fecha_siembra es la inicial
    ADD COLUMN IF NOT EXISTS ciclo_dias           INTEGER,
    ADD COLUMN IF NOT EXISTS estado_cultivo       VARCHAR(40),      -- momento siembra, emergencia, …
    ADD COLUMN IF NOT EXISTS ha_perdidas          NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS ha_cosechadas        NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS semilla_categoria    VARCHAR(60),
    ADD COLUMN IF NOT EXISTS semilla_lote         VARCHAR(80),
    ADD COLUMN IF NOT EXISTS semilla_kg           NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS densidad_sem_m       NUMERIC(8,2),
    ADD COLUMN IF NOT EXISTS dosis_kg_ha          NUMERIC(8,2),
    ADD COLUMN IF NOT EXISTS distancia_surcos_cm  NUMERIC(6,1),
    ADD COLUMN IF NOT EXISTS profundidad_cm       NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS sembradora           VARCHAR(150),     -- máquina o servicio que sembró
    ADD COLUMN IF NOT EXISTS responsable          VARCHAR(150),
    ADD COLUMN IF NOT EXISTS clima                VARCHAR(200),
    ADD COLUMN IF NOT EXISTS incidentes           TEXT,
    ADD COLUMN IF NOT EXISTS preparacion_id       INTEGER,
    ADD COLUMN IF NOT EXISTS sin_liberacion_motivo TEXT,            -- se sembró sin lote liberado: por qué
    ADD COLUMN IF NOT EXISTS origen               VARCHAR(40),      -- 'sistema' | 'carga INV-26' …
    ADD COLUMN IF NOT EXISTS actualizado_por      INTEGER REFERENCES usuarios(id);

-- Un lote puede tener dos variedades del mismo cultivo (A13: Syngenta y SW4864).
-- La regla anterior (lote, campaña, cultivo) lo impedía; ahora es (lote, campaña, cultivo, variedad).
ALTER TABLE siembras DROP CONSTRAINT IF EXISTS siembras_lote_id_campania_id_cultivo_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_siembras_lote_campania_cultivo_variedad
    ON siembras (lote_id, campania_id, upper(cultivo), upper(coalesce(variedad, '')));

-- Avance diario: ha sembradas cada día (la suma es el área sembrada)
CREATE TABLE IF NOT EXISTS siembras_avance (
    id          SERIAL PRIMARY KEY,
    siembra_id  INTEGER NOT NULL REFERENCES siembras(id) ON DELETE CASCADE,
    fecha       DATE NOT NULL,
    ha          NUMERIC(10,2) NOT NULL CHECK (ha > 0),
    observacion VARCHAR(300),
    registrado_por VARCHAR(150),
    created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_siembras_avance ON siembras_avance (siembra_id, fecha);

-- ── 3. Preparación del Área (RV.PPRO.02 · RV.FPRO.02.1) ─────────────────────
-- Una orden de preparación por lote y campaña: contexto, inspección, labores,
-- enmiendas, desvíos y liberación (4 bloques del Control Integral).
CREATE TABLE IF NOT EXISTS preparaciones (
    id                  SERIAL PRIMARY KEY,
    numero              INTEGER,
    campania_id         INTEGER NOT NULL REFERENCES campanias(id),
    lote_id             INTEGER NOT NULL REFERENCES lotes_mapa(id),
    estado              VARCHAR(20) NOT NULL DEFAULT 'programada'
                        CHECK (estado IN ('programada', 'en_labores', 'liberada', 'anulada')),
    -- Bloque 1: contexto y planificación
    area_ha             NUMERIC(10,2),
    cultivo_establecer  VARCHAR(50),
    sistema_preparacion VARCHAR(80),
    fecha_inicio        DATE,
    fecha_fin           DATE,
    clima               VARCHAR(200),
    cultivo_anterior    VARCHAR(100),
    observaciones       TEXT,
    -- Bloque 2: inspección inicial
    insp_fecha          DATE,
    insp_accesos        VARCHAR(20),
    insp_drenajes       VARCHAR(20),
    insp_erosion        VARCHAR(20),
    insp_compactacion   VARCHAR(20),
    insp_malezas        VARCHAR(20),
    insp_observaciones  TEXT,
    insp_por            VARCHAR(150),
    -- Muestreo y análisis de suelo (si la gerencia lo dispone)
    suelo_requerido     BOOLEAN NOT NULL DEFAULT FALSE,
    suelo_fecha         DATE,
    suelo_laboratorio   VARCHAR(150),
    suelo_ph            NUMERIC(4,2),
    suelo_textura       VARCHAR(80),
    suelo_mo            NUMERIC(6,2),
    suelo_salinidad     VARCHAR(80),
    suelo_nutrientes    TEXT,
    suelo_enmiendas     TEXT,
    -- Bloque 4: inspección final y liberación
    lib_nivelacion      BOOLEAN,
    lib_drenajes        BOOLEAN,
    lib_humedad         BOOLEAN,
    lib_obstaculos      BOOLEAN,
    lib_condiciones     BOOLEAN,
    lib_area_habilitada NUMERIC(10,2),
    lib_observaciones   TEXT,
    liberado_por        VARCHAR(150),
    liberado_en         TIMESTAMPTZ,
    lib_firma           TEXT,
    anulada_motivo      TEXT,
    creado_por          INTEGER REFERENCES usuarios(id),
    creado_por_nombre   VARCHAR(150),
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_preparaciones_lote_campania
    ON preparaciones (campania_id, lote_id) WHERE estado <> 'anulada';
CREATE INDEX IF NOT EXISTS idx_preparaciones_campania ON preparaciones (campania_id, estado);

-- Riesgos (con su medida) y oportunidades (con cómo evaluar su eficacia), por separado
CREATE TABLE IF NOT EXISTS preparacion_riesgos (
    id              SERIAL PRIMARY KEY,
    preparacion_id  INTEGER NOT NULL REFERENCES preparaciones(id) ON DELETE CASCADE,
    tipo            VARCHAR(12) NOT NULL CHECK (tipo IN ('riesgo', 'oportunidad')),
    descripcion     VARCHAR(500) NOT NULL,
    accion          VARCHAR(500),          -- riesgo: medida de mitigación · oportunidad: cómo medir su eficacia
    resultado       VARCHAR(500),          -- lo que se comprobó al cerrar
    estado          VARCHAR(10) NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
    registrado_por  VARCHAR(150),
    cerrado_por     VARCHAR(150),
    cerrado_en      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prep_riesgos ON preparacion_riesgos (preparacion_id);

-- Labores mecánicas y de limpieza, con la revisión de la máquina antes de empezar
CREATE TABLE IF NOT EXISTS preparacion_labores (
    id              SERIAL PRIMARY KEY,
    preparacion_id  INTEGER NOT NULL REFERENCES preparaciones(id) ON DELETE CASCADE,
    fecha           DATE NOT NULL,
    labor           VARCHAR(60) NOT NULL,
    tractor_id      INTEGER REFERENCES tractores(id),
    maquina         VARCHAR(150),
    implemento      VARCHAR(150),
    operador        VARCHAR(150),
    ha              NUMERIC(10,2),
    horas           NUMERIC(8,2),
    diesel_l        NUMERIC(10,2),
    costo_bs        NUMERIC(12,2),
    checklist       JSONB NOT NULL DEFAULT '{}'::jsonb,
    observaciones   VARCHAR(500),
    anulada         BOOLEAN NOT NULL DEFAULT FALSE,
    anulada_motivo  VARCHAR(300),
    registrado_por  VARCHAR(150),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prep_labores ON preparacion_labores (preparacion_id, fecha);

-- Enmiendas (cal, yeso, materia orgánica…); salen de bodega con su Nota de Salida
CREATE TABLE IF NOT EXISTS preparacion_enmiendas (
    id              SERIAL PRIMARY KEY,
    preparacion_id  INTEGER NOT NULL REFERENCES preparaciones(id) ON DELETE CASCADE,
    fecha           DATE NOT NULL,
    enmienda        VARCHAR(60) NOT NULL,
    producto_id     INTEGER REFERENCES productos(id),
    producto        VARCHAR(150),
    cantidad        NUMERIC(12,2),
    unidad          VARCHAR(20),
    ha              NUMERIC(10,2),
    nota_salida     VARCHAR(60),
    observaciones   VARCHAR(500),
    anulada         BOOLEAN NOT NULL DEFAULT FALSE,
    anulada_motivo  VARCHAR(300),
    registrado_por  VARCHAR(150),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prep_enmiendas ON preparacion_enmiendas (preparacion_id, fecha);

-- Desvíos y contingencias, comunicados en el momento y abiertos hasta resolverse
CREATE TABLE IF NOT EXISTS preparacion_desvios (
    id              SERIAL PRIMARY KEY,
    preparacion_id  INTEGER NOT NULL REFERENCES preparaciones(id) ON DELETE CASCADE,
    fecha           DATE NOT NULL,
    tipo            VARCHAR(40) NOT NULL,
    descripcion     VARCHAR(600) NOT NULL,
    impacto         VARCHAR(500),
    accion          VARCHAR(500),
    estado          VARCHAR(10) NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
    registrado_por  VARCHAR(150),
    cerrado_por     VARCHAR(150),
    cerrado_en      TIMESTAMPTZ,
    cierre          VARCHAR(500),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prep_desvios ON preparacion_desvios (preparacion_id, estado);

-- ── 4. Planificación (RV.PPRO.01 · RV.FPRO.01.1 Programa Maestro de Campaña) ──
-- Paquete tecnológico: la "receta" por hectárea (pestaña 4 del Programa Maestro)
CREATE TABLE IF NOT EXISTS paquetes_tecnologicos (
    id            SERIAL PRIMARY KEY,
    nombre        VARCHAR(120) NOT NULL,
    cultivo       VARCHAR(50)  NOT NULL,
    moneda        VARCHAR(3)   NOT NULL DEFAULT 'USD' CHECK (moneda IN ('USD', 'BOB')),
    descripcion   VARCHAR(500),
    activo        BOOLEAN NOT NULL DEFAULT TRUE,
    creado_por    VARCHAR(150),
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS paquete_items (
    id            SERIAL PRIMARY KEY,
    paquete_id    INTEGER NOT NULL REFERENCES paquetes_tecnologicos(id) ON DELETE CASCADE,
    orden         INTEGER NOT NULL DEFAULT 0,
    etapa         VARCHAR(60) NOT NULL,           -- Siembra, Secuencial, Aplicación 1…, Desecación, Cosecha
    dds           INTEGER,                        -- días después de la siembra (columna "q" del Excel)
    clase         CHAR(1) NOT NULL CHECK (clase IN ('I', 'L', 'C')),   -- Insumo, Labor, Cosecha
    descripcion   VARCHAR(200) NOT NULL,          -- labor o insumo
    tipo          VARCHAR(60),                    -- Herbicida, Fungicida, Semilla, MOFT…
    casa_comercial VARCHAR(100),
    producto_id   INTEGER REFERENCES productos(id),
    unidad        VARCHAR(20),                    -- Litros, Kilos, ha…
    precio        NUMERIC(12,4),                  -- precio por unidad (moneda del paquete)
    dosis         NUMERIC(12,4),                  -- por hectárea
    porcentaje    NUMERIC(5,1) NOT NULL DEFAULT 100   -- % del área que la recibe
);
CREATE INDEX IF NOT EXISTS idx_paquete_items ON paquete_items (paquete_id, orden);

-- Plan de la campaña: borrador mientras se arma; al aprobarlo queda la línea base
CREATE TABLE IF NOT EXISTS planes_campania (
    id             SERIAL PRIMARY KEY,
    campania_id    INTEGER NOT NULL UNIQUE REFERENCES campanias(id),
    estado         VARCHAR(12) NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'aprobado')),
    tipo_cambio    NUMERIC(8,3) NOT NULL DEFAULT 6.96,     -- Bs por US$
    precios        JSONB NOT NULL DEFAULT '{}'::jsonb,       -- precio de venta esperado por cultivo, Bs/t
    observaciones  TEXT,
    linea_base     JSONB,                                    -- foto del plan al aprobarlo
    aprobado_por   VARCHAR(150),
    aprobado_en    TIMESTAMPTZ,
    creado_por     VARCHAR(150),
    created_at     TIMESTAMPTZ DEFAULT NOW(),
    updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- Pestaña 1: plan de siembra por lote
CREATE TABLE IF NOT EXISTS plan_lotes (
    id                  SERIAL PRIMARY KEY,
    plan_id             INTEGER NOT NULL REFERENCES planes_campania(id) ON DELETE CASCADE,
    lote_id             INTEGER NOT NULL REFERENCES lotes_mapa(id),
    area_ha             NUMERIC(10,2) NOT NULL,
    cultivo             VARCHAR(50) NOT NULL,
    variedad            VARCHAR(100),
    uso                 VARCHAR(20),
    sistema_preparacion VARCHAR(80),
    fecha_siembra_est   DATE,
    densidad            VARCHAR(50),
    rendimiento_meta    NUMERIC(8,2),         -- t/ha
    maquinaria          VARCHAR(200),
    paquete_id          INTEGER REFERENCES paquetes_tecnologicos(id),
    observaciones       VARCHAR(500)
);
CREATE INDEX IF NOT EXISTS idx_plan_lotes ON plan_lotes (plan_id);

-- Pestaña 2: preparación del suelo prevista
CREATE TABLE IF NOT EXISTS plan_preparacion (
    id                  SERIAL PRIMARY KEY,
    plan_id             INTEGER NOT NULL REFERENCES planes_campania(id) ON DELETE CASCADE,
    lote_id             INTEGER REFERENCES lotes_mapa(id),
    cultivo             VARCHAR(50),
    sistema_preparacion VARCHAR(80),
    labor               VARCHAR(80) NOT NULL,
    potencia_hp         NUMERIC(6,1),
    rendimiento_ha_dia  NUMERIC(8,2),
    diesel_l_ha         NUMERIC(8,2),
    fecha_inicio        DATE,
    fecha_fin           DATE
);
CREATE INDEX IF NOT EXISTS idx_plan_preparacion ON plan_preparacion (plan_id);

-- Pestañas 3 y 5: personal y maquinaria
CREATE TABLE IF NOT EXISTS plan_recursos (
    id          SERIAL PRIMARY KEY,
    plan_id     INTEGER NOT NULL REFERENCES planes_campania(id) ON DELETE CASCADE,
    clase       VARCHAR(12) NOT NULL CHECK (clase IN ('personal', 'maquinaria')),
    nombre      VARCHAR(150) NOT NULL,     -- persona · código o equipo
    detalle1    VARCHAR(150),              -- cargo/rol · equipo/modelo
    detalle2    VARCHAR(150),              -- especialidad/labor · implemento
    detalle3    VARCHAR(100),              -- tipo de contrato · potencia/ancho
    estatus     VARCHAR(60),               -- estatus · horas máquina por ha
    cantidad    NUMERIC(8,2)
);
CREATE INDEX IF NOT EXISTS idx_plan_recursos ON plan_recursos (plan_id, clase);

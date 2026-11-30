-- Prerrequisito de 018_trazabilidad_siembras.sql en una instalación nueva.
-- Es la misma tabla que creaba init.js al arrancar, sin cargar datos operativos.
-- La vista de progreso de 020 también necesita estas columnas de init.js.
ALTER TABLE tareas_fitosanitarias
    ADD COLUMN IF NOT EXISTS lotes_ids JSONB DEFAULT '[]',
    ADD COLUMN IF NOT EXISTS puntos_gps JSONB DEFAULT '[]';

CREATE TABLE IF NOT EXISTS ordenes_carga (
    id SERIAL PRIMARY KEY,
    nro_orden INTEGER,
    estado VARCHAR(20) NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','completa')),
    creado_por INTEGER REFERENCES usuarios(id),
    fecha_despacho DATE,
    hora_despacho TIME,
    origen VARCHAR(100),
    nro_camion INTEGER,
    transportadora VARCHAR(150),
    tipo_camion VARCHAR(80),
    placa VARCHAR(30),
    nombre_chofer VARCHAR(150),
    ci_chofer VARCHAR(30),
    tel_chofer VARCHAR(30),
    codigo_precinto VARCHAR(60),
    cultivo VARCHAR(100),
    lotes_cosechados TEXT,
    ha_cosechadas NUMERIC(8,2),
    pct_llenado NUMERIC(5,1),
    peso_tara_campo NUMERIC(12,2),
    humedad NUMERIC(5,2),
    peso_neto_campo NUMERIC(12,2),
    impurezas NUMERIC(5,2),
    uso_propio_tn NUMERIC(10,3),
    silo_destino VARCHAR(150),
    cliente VARCHAR(150),
    nombre_propietario VARCHAR(150),
    codigo_propietario VARCHAR(60),
    nota TEXT,
    fecha_balanza DATE,
    hora_balanza TIME,
    peso_tara_balanza NUMERIC(12,2),
    peso_bruto_balanza NUMERIC(12,2),
    peso_neto_balanza NUMERIC(12,2),
    fecha_recepcion_industria DATE,
    hora_llegada_industria TIME,
    nro_guia_recepcion VARCHAR(60),
    peso_bruto_industria NUMERIC(12,2),
    peso_neto_industria NUMERIC(12,2),
    fecha_creacion TIMESTAMP DEFAULT NOW(),
    fecha_modificacion TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_oc_estado ON ordenes_carga(estado);
CREATE INDEX IF NOT EXISTS idx_oc_fecha ON ordenes_carga(fecha_despacho);

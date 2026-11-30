-- ═══════════════════════════════════════════════════════════════════════════════
-- Migración 035: control de combustible (diésel y gasolina)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Reemplaza el Excel "Balance de combustible y lubricantes" (RV.FADM.01.2):
--   ingresos al tanque (compras, devoluciones), salidas con vale numerado a cada
--   máquina o vehículo, ajustes por medición del tanque, y el saldo calculado.
-- Solo crea tablas nuevas: no toca ningún dato existente.

-- Máquinas y vehículos que cargan combustible (tractores, fumigadoras, motos, motobombas…)
CREATE TABLE IF NOT EXISTS combustible_equipos (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,              -- "Tractor Valtra", "Moto XR roja"
    tipo VARCHAR(30) NOT NULL DEFAULT 'otro',  -- tractor, fumigadora, cosechadora, skidder, camioneta, moto, motobomba, generador, otro
    combustible VARCHAR(10) NOT NULL DEFAULT 'diesel' CHECK (combustible IN ('diesel', 'gasolina')),
    placa VARCHAR(20),
    propietario VARCHAR(120),                  -- vacío = de la hacienda; si no, de quién es (cosechadora alquilada)
    medidor VARCHAR(12) CHECK (medidor IN ('horometro', 'odometro')),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    observaciones TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_combustible_equipos_nombre ON combustible_equipos (upper(nombre));

-- Cada litro que entra o sale del tanque
CREATE TABLE IF NOT EXISTS combustible_movimientos (
    id SERIAL PRIMARY KEY,
    combustible VARCHAR(10) NOT NULL CHECK (combustible IN ('diesel', 'gasolina')),
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('ingreso', 'egreso', 'ajuste')),
    fecha DATE NOT NULL,
    -- ingreso y egreso: siempre positivo; ajuste: + o − (diferencia con la medición del tanque)
    litros NUMERIC(12, 2) NOT NULL CHECK (litros <> 0),
    -- Ingreso
    proveedor VARCHAR(120),                    -- Saye SRL, Aguai, o de dónde volvió
    documento VARCHAR(60),                     -- hoja de ruta o factura
    precio_litro NUMERIC(10, 2),
    -- Egreso
    numero_vale INTEGER,
    equipo_id INTEGER REFERENCES combustible_equipos (id),
    entregado_a VARCHAR(120),                  -- chofer u operador que recibe
    lectura NUMERIC(12, 1),                    -- horómetro (h) u odómetro (km) al cargar
    labor VARCHAR(160),                        -- implemento, labor o lote ("con rastra", "lote A13")
    observaciones TEXT,
    anulado BOOLEAN NOT NULL DEFAULT FALSE,
    motivo_anulacion TEXT,
    anulado_por VARCHAR(120),
    anulado_en TIMESTAMPTZ,
    creado_por VARCHAR(120),
    origen VARCHAR(20) NOT NULL DEFAULT 'sistema',   -- sistema | excel (carga del historial)
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CHECK (tipo = 'ajuste' OR litros > 0),
    CHECK (tipo <> 'egreso' OR numero_vale IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ix_combustible_mov_fecha ON combustible_movimientos (combustible, fecha);
CREATE INDEX IF NOT EXISTS ix_combustible_mov_equipo ON combustible_movimientos (equipo_id);
-- Un número de vale no se repite (por combustible), salvo que el vale se haya anulado
CREATE UNIQUE INDEX IF NOT EXISTS ux_combustible_vale ON combustible_movimientos (combustible, numero_vale)
    WHERE tipo = 'egreso' AND NOT anulado;

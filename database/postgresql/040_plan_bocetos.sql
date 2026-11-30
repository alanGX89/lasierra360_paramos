-- Capa de trabajo de planificación. No altera lotes, siembras ni otros módulos.
CREATE TABLE IF NOT EXISTS plan_bocetos (
    campania_id INTEGER PRIMARY KEY REFERENCES campanias(id),
    contenido JSONB NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    actualizado_por VARCHAR(150) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

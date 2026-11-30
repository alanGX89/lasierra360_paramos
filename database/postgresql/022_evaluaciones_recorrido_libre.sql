-- Liga cada evaluación fitosanitaria al recorrido (grabación GPS) en el que
-- se hizo, cuando fue un análisis "libre" sin tarea asignada. Un mismo
-- recorrido libre puede tener varios análisis (el auxiliar camina, marca
-- uno, sigue caminando, marca otro) — la web necesita esto para agrupar
-- por ruta y fecha, no solo por análisis individual.
ALTER TABLE evaluaciones_fitosanitarias
    ADD COLUMN IF NOT EXISTS recorrido_local_uuid VARCHAR(36);

CREATE INDEX IF NOT EXISTS idx_evaluaciones_recorrido_uuid
    ON evaluaciones_fitosanitarias (recorrido_local_uuid)
    WHERE recorrido_local_uuid IS NOT NULL;

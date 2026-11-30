-- Restaura un lote dado de baja por error.
-- Reemplazar <ID> por el id del lote (verlo en mapas_diagnostico.sql, sección "Últimas bajas").
--
--   docker exec -it lasierra360-db psql -U postgres -d "LaSierra360" -c "UPDATE lotes_mapa SET activo = TRUE, baja_por = NULL, baja_en = NULL, updated_at = NOW() WHERE id = <ID> AND NOT activo RETURNING id, nombre;"
--
-- Si falla con "duplicate key ... uq_lotes_mapa_nombre_activo" es porque ya existe
-- otro lote activo con ese nombre: renombrar uno de los dos antes.

UPDATE lotes_mapa
   SET activo = TRUE, baja_por = NULL, baja_en = NULL, updated_at = NOW()
 WHERE id = :id AND NOT activo
RETURNING id, nombre;

INSERT INTO lotes_mapa_auditoria (lote_id, nombre, accion)
SELECT id, nombre, 'restaurar' FROM lotes_mapa WHERE id = :id;

-- Uso con variable:
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" -v id=123 < database/contingencias/mapas_restaurar_lote.sql

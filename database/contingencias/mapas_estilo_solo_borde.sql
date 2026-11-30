-- Deja los lotes importados desde DXF con borde ámbar y SIN relleno,
-- para que no tapen la imagen satelital. Los lotes dibujados a mano no se tocan.
--   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/mapas_estilo_solo_borde.sql

UPDATE lotes_mapa
   SET color = '#fbbf24', color_relleno = '#fbbf24', opacidad = 0, grosor = 2, updated_at = NOW()
 WHERE metadatos->>'origen' = 'DXF';

SELECT count(*) AS lotes_actualizados FROM lotes_mapa WHERE metadatos->>'origen' = 'DXF' AND opacidad = 0;

# Capa "Hidrografía / agua" — JRC Global Surface Water

`occurrence_lotes.png` es un recorte procesado del dataset público **JRC Global
Surface Water** (Comisión Europea, dominio público CC-BY 4.0), producto
"occurrence": para cada píxel, qué porcentaje de los meses entre 1984 y 2020
se detectó agua satelitalmente. No es una fecha puntual — es una frecuencia
histórica, útil para ver zonas anegadizas recurrentes cerca de los lotes.

- **Fuente original:** https://storage.googleapis.com/global-surface-water/downloads2/occurrence/occurrence_70W_10S_v1_1.tif
- **Bounds del recorte (WGS84, `[[south, west], [north, east]]` para Leaflet):**
  `[[-16.44659818, -63.75760499], [-16.20884818, -63.51485499]]`
  (bbox real de los 176 lotes registrados + ~6 km de margen)
- **Procesamiento:** recorte con `rasterio` a esos bounds, conversión a RGBA
  con escala celeste→azul oscuro según % de ocurrencia, transparente donde
  el valor es < 5% (ruido del sensor) o 255 (sin dato).
- **Para regenerarlo** (ej. si se agregan lotes fuera de este bbox, o para
  actualizar a una versión más nueva del dataset): volver a descargar el
  `.tif` de la fuente, recortar con las coordenadas de
  `SELECT MIN/MAX ... FROM lotes_mapa, jsonb_array_elements(coordenadas)`,
  y reconvertir con el mismo esquema de color.

Se sirve como archivo estático en `/static/hidrografia/occurrence_lotes.png`
(ver `src/backend/server.js`) y se muestra en el módulo de Mapas como
`L.imageOverlay` con esos bounds — no es una capa de teselas dinámica.

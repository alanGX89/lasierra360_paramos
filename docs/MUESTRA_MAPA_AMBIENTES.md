# Muestra: mapa de ambientes A13-1

Este documento describe la prueba inicial de comparación de zoom. En producción
ya quedó únicamente A13-1 a zoom 21, dentro de Capas → Mapas de ambientes.
Para nuevas cargas, seguir [Proceso por lote](ambientes/PROCESO_POR_LOTE.md):
el conversor ahora identifica cada lote por su nombre y usa zoom 21 por defecto.

La capa temática utiliza teselas XYZ PNG con transparencia, zoom nativo 14–19,
CRS de salida EPSG:3857 y límites WGS84. El origen conserva su georreferenciación
WGS84 / UTM 20S (EPSG:32720). Las clases 1, 2 y 3 se representan en rojo
`#e31a1c`, amarillo `#f6ee2b` y verde `#18e441`, respectivamente.

Se procesa únicamente `CLASIFICACION/A13-1.tif`, no el conjunto de archivos.
El remuestreo es por vecino más cercano para conservar las clases; NoData se
convierte en transparencia. La conversión reduce el detalle al necesario para
zoom 19: el TIFF original debe conservarse para análisis.
Los valores residuales superiores a 3 usan el verde del extremo de la rampa,
como la configuración QGIS sin recorte; el generador informa cuántos encuentra.

## Generación

Con Python, GDAL y NumPy instalados (por ejemplo, el Python incluido en QGIS):

```text
python scripts/generar_ambientes.py "F:\MAPA DE AMBIENTES RIO VERDE\CLASIFICACION\A13-1.tif" carpeta-nueva --maxzoom 19
```

Produce `ambientes-a13-1-z19/z/x/y.png`, un TIFF RGBA intermedio y `capa.json`.
La carpeta de salida debe ser nueva. El generador no registra ni publica la capa.

Para comparar el detalle del mismo lote, usar `--maxzoom 20` y `--maxzoom 21`
en carpetas nuevas independientes. Estas variantes se generan desde el TIFF
original, no ampliando la versión de 19, y producen las capas
`ambientes-a13-1-z20` y `ambientes-a13-1-z21`. Para discos externos lentos,
copiar primero el TIFF a una carpeta temporal local acelera las lecturas.

El visor permite acercarse hasta zoom 21. Las tres casillas se identifican como
**Mapa de ambientes — A13-1 — Zoom 19 / 20 / 21**. Para comparar, activar
una sola versión a la vez, mantener el mismo encuadre y acercarse hasta 21.
Las versiones de 19 y 20 amplían su último nivel; la de 21 conserva su detalle
nativo. Si se activan varias, la capa superior puede ocultar las inferiores.

## Publicación y selección

Copiar solo `ambientes-a13-1/` al directorio persistente `uploads/tiles/` y añadir
la entrada de `capa.json` al registro existente **sin reemplazar las demás capas**.
En producción, `/app/uploads` está montado desde el volumen Docker
`lasierra360-rasters`; no corresponde al directorio `uploads` del checkout.
Respaldar el registro y el frontend antes de publicar.

El módulo Mapas muestra un control de capas con la casilla
**Mapa de ambientes — A13-1**, apagada inicialmente. También está disponible
en el selector del mapa de planificación. Los otros visores de ortofotos omiten
las capas opcionales apagadas para no mezclarlas con las fotografías.

Los campos nuevos del registro son `seleccionable`, `visiblePorDefecto`,
`titulo`, `tema`, `propiedad`, `lote` y `leyenda`. Las capas existentes sin
`seleccionable` conservan su carga automática. El zoom nativo termina en 19;
al acercarse más, Leaflet amplía ese nivel sin pedir teselas de zoom 20.

Las fotografías nuevas se prepararán hasta zoom nativo 20. Esta muestra no
regenera ni elimina los niveles de las fotografías existentes.

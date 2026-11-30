# Estimación de almacenamiento de las teselas RGB

La carga se completó posteriormente: **10,220 GB medidos en la categoría**,
con 70 mapas y 0 pendientes. Este documento conserva el análisis previo.
Ver [resultados reales](CARGAS_REALIZADAS_RGB.md).

Análisis local del 2026-11-06, sin nuevas publicaciones.

Se seleccionaron 71 archivos LOTE*.rgb.tif, de 9.142.711.871 bytes.
Hay 16 satelitales (aproximadamente 5 m/píxel) y 55 de alta resolución antes de deduplicar.
Las dos imágenes A2N tienen iguales todos los píxeles RGBA y la georreferenciación;
se excluye una copia, dejando 70 imágenes y 8.928.917.059 bytes de originales.
A2N ya está publicado: quedan 69 imágenes, con 8.715.122.247 bytes de originales.
B20 SATELITE y B20 RECORTADO tienen dimensiones y envolventes distintas; no se deduplican.

## Conversiones medidas

Se reutilizó la carga A2N y se convirtieron localmente tres muestras adicionales
con preparar_ortofoto.py: bilinear, transparencia, EPSG:3857, PNG XYZ 256 × 256,
niveles 14–21. Las tres muestras adicionales no se empaquetaron ni publicaron.

| Muestra | MB originales | MB de teselas | Teselas |
|---|---:|---:|---:|
| LOTE  A2N/LOTE A2N.rgb.tif | 213.795 | 182.239 | 1596 |
| LOTE B1/LOTE B1 RECORTADO.rgb.tif | 132.003 | 223.946 | 2051 |
| LOTE A13/LOTE A13 RECORTADO.rgb.tif | 634.502 | 589.046 | 3992 |
| LOTE C15P/LOTE C15P SATELITE RECORTADO.rgb.tif | 0.017 | 4.497 | 349 |

## Extrapolación y reserva

Se separan satelitales y alta resolución. Para las imágenes de alta resolución
se compara una extrapolación por bytes de origen con otra por superficie opaca
aproximada: se muestrea el alfa a un máximo de 256 × 256 y se usa el determinante
de la transformación geográfica. Esta superficie no es una mensura ni elimina
solapamientos. Los satelitales se extrapolan por superficie con la muestra C15P.

- Por peso de origen: **9.33 GB** de teselas totales.
- Por superficie opaca muestreada: **10.84 GB** de teselas totales.
- Adicional pendiente, descontando A2N: **9.15–10.66 GB**, orientativamente.
- Reserva propuesta para las teselas: **15 GB**, más el espacio temporal de publicación.

Son dos estimaciones de trabajo, no límites garantizados ni intervalos estadísticos.
El resultado exacto solo se obtiene convirtiendo todos los archivos. La textura,
compresión JPEG interna del TIFF, transparencia y resolución explican que algunos
PNG pesen más que el TIFF. La transferencia TAR puede tener un peso distinto.
El espacio indicado no incluye originales, respaldos, ocupación por bloques del
sistema de archivos ni intermedios. No se aplicaron cambios en producción.

Ver [inventario y pendientes](LISTA_RGB.md), [mediciones y cálculo](ESTIMACION_RGB.json)
y [comprobación de duplicidad A2N](DUPLICADOS_RGB.json).

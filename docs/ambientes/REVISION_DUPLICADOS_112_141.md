# Revisión de duplicados: archivos 112–141

Fecha: 2026-11-04. Origen: `F:\AMBIENTES\CLASIFICACION`.

Se revisaron las cabeceras de los 141 TIFF: dimensiones, bandas, tipo de dato,
NoData, transformación geográfica y CRS. Los únicos grupos con la misma
cuadrícula que afectan a esta tanda son 112/113, 128/129 y 134/135/136.
Igual tamaño o cuadrícula no se consideró prueba suficiente de duplicación.

En esos grupos se calcularon SHA-256 del archivo completo y de todos los
píxeles. Como existen diferencias en los TIFF, también se compararon **todos**
los píxeles de la clasificación visible con la rampa usada por el conversor:
NoData transparente, clases 1/2/3 y valores residuales superiores a 3 verdes.
Las comparaciones no se limitaron a una muestra ni a una vista reducida.

| Archivos | Diferencias de clasificación visible | Decisión |
|---|---:|---|
| 112 — CLAS 15.tif / 113 — CLAS A15.tif | 77.399.811 de 229.250.950 píxeles (33,76205 %) | Conservar ambos: son mapas distintos. |
| 128 — CLAS A13-2.tif / 129 — CLAS A13.tif | 0 de 387.781.533 píxeles | Conservar A13-2 y omitir A13: mismo mapa visible. |
| 134 — A16N-A16P.tif / 136 — CLAS A16N-A16P.tif | 4.151 de 514.273.494 píxeles (0,00080716 %) | Conservar el archivo CLAS para el mismo lote A16N-A16P. La otra variante se omite, pero **no es idéntica**. |
| 135 — A16N.tif / 136 — CLAS A16N-A16P.tif | 153.881.900 de 514.273.494 píxeles (29,92219 %) | Conservar ambos: A16N es una clasificación distinta. |
| 131 — A13-1.tif | Lote ya registrado y límites WGS84 coincidentes | Conservar la capa existente; no volver a publicar. |

La elección del archivo CLAS de A16N-A16P evita registrar dos veces el mismo
nombre de lote. No implica que sus 4.151 diferencias sean errores: se conserva
el TIFF original de la variante omitida, sin modificarlo ni borrarlo.

El resultado es un plan de **27 capas nuevas**, dos archivos omitidos por
duplicación o variante del mismo lote (129 y 134), y uno ya publicado (131).
La publicación efectiva y sus comprobaciones se registran en
[Cargas realizadas](CARGAS_REALIZADAS.md).

Los hashes y comparaciones detalladas se guardaron localmente en
`%TEMP%\rio-verde-lotes-112-141-20261104\deduplicacion.json` y se conservan
en el archivo `PRUEBAS_DUPLICADOS_112_141.json` de esta carpeta.
Las rutas de caché temporal se excluyen de esa copia documental.

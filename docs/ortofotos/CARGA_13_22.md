# Ortofotos 13–22 — Bloque A completado

Publicadas el **2026-11-04, hora de Bolivia**, entre 21:17 y 22:45
(2026-11-05 01:17–02:45 UTC).

Origen: `F:\BLOQUE A`. Se procesaron exclusivamente las diez imágenes
pendientes, números 13 a 22 del inventario.

| Nº | TIFF | Teselas | MB publicados |
|---:|---|---:|---:|
| 13 | A5P.tif | 2.041 | 201,61 |
| 14 | A15.tif | 2.820 | 328,83 |
| 15 | A14.tif | 3.086 | 364,41 |
| 16 | A4P.tif | 2.407 | 278,67 |
| 17 | A2P.tif | 2.284 | 279,25 |
| 18 | A3P-A3C.tif | 2.476 | 288,04 |
| 19 | A16N-A16P.tif | 7.166 | 793,41 |
| 20 | A2N-A2C-A3N.tif | 3.623 | 487,67 |
| 21 | A1N.tif | 6.722 | 925,82 |
| 22 | A1P.tif | 7.667 | 1.006,60 |
| **Total** | **10 ortofotos** | **40.292** | **4.954,30** |

Peso exacto publicado: **4.954.304.533 bytes — 4,954 GB decimales**.
Los TIFF de esta tanda suman **121.145.381.450 bytes — 121,145 GB**;
se conservaron en su carpeta original y no se subieron al servidor.
Los tamaños publicados corresponden al contenido PNG; el espacio asignado
por el sistema de archivos puede diferir.

## Visualización y proceso

PNG RGBA de 256 × 256, esquema XYZ, niveles 14–21, reproyectados desde el CRS
del GeoTIFF a EPSG:3857, con fotografía RGB y contornos transparentes.
Los nombres compuestos se conservan como una sola capa.

Se activan en **Ver Mapas → Capas → Ortomosaicos**. Empiezan apagadas, con
búsqueda, ojo para centrar y selección individual o de todas las ortofotos.
Los ambientes se mantienen por encima cuando se activan ambos temas.

La conversión se realizó de una imagen por vez, mientras se enviaba la
anterior. Se comprobó el espacio disponible antes de comenzar y durante
el procesamiento de los TIFF mayores. Los intermedios se eliminaron
automáticamente; las salidas preparadas permanecen en
`%TEMP%\ortofoto-<lote>-z21`, con `capa.json` y `proceso.json`.

Para los paquetes grandes, el publicador se ajustó localmente para calcular
SHA-256 por bloques en ambos extremos, sin leer el paquete completo en memoria.
Se comprobó que el hash coincide con el cálculo anterior y se usó en las
publicaciones reales. También se añadieron indicadores de progreso de copia
y reproyección, sin cambiar los parámetros de imagen.

## Verificación y respaldos

- Validación local de cabeceras PNG, dimensiones, coordenadas y los ocho zooms.
- Transferencia SCP y comprobación SHA-256 antes de registrar cada capa.
- Registro bloqueado, respaldado y actualizado de forma atómica por imagen.
- **80 teselas públicas comprobadas**, una por nivel y capa, comparadas por
  SHA-256 con el archivo de producción.
- Los conteos, pesos y límites geográficos locales coinciden con producción.
- Las **152 entradas anteriores** del registro se conservaron idénticas.
- Revisión visual de una tesela de A1P de zoom 21. No se realizó una sesión
  visual autenticada en el navegador de producción durante esta tanda.
- No se reiniciaron servicios ni se modificó el frontend de la aplicación.

Respaldo anterior a toda la tanda:
`/root/backups/ortofotos-13-22-20261105T011201Z/registro.json`.
La misma carpeta contiene `verificacion.json`, `resumen-final.json` y
`verificar.py`. Los respaldos individuales están en `/root/backups/`, con
el patrón `ambiente-ortofoto-<lote>-z21-<fechaUTC>`.

Copia local de los límites, fechas, URLs y hashes verificados:
[VERIFICACION_13_22.json](VERIFICACION_13_22.json).

## Estado final de Bloque A

**22 TIFF cargados y verificados; 0 pendientes**.
Las 22 ortofotos de esta carpeta suman **65.556 teselas** y
**7.864.703.996 bytes — 7,865 GB**, sin incluir la ortofoto original `tif1`.
El conjunto de TIFF originales pesa **172.703.151.218 bytes — 172,703 GB**.

Registro de producción: **162 capas**, con **139 mapas de ambientes y
23 ortofotos** (22 de Bloque A más `tif1`). Las 23 ortofotos son seleccionables
y empiezan apagadas.

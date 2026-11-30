# Ortofotos 3–12 — Bloque A

Publicadas el **2026-11-04, hora de Bolivia**, entre 20:31 y 21:08
(2026-11-05 00:31–01:08 UTC).

Origen: `F:\BLOQUE A`. Se procesaron exclusivamente los números 3 a 12
del inventario, conservando los nombres compuestos como una sola capa.

| Nº | TIFF | Teselas | MB publicados |
|---:|---|---:|---:|
| 3 | A9P-A10P-A11P.tif | 2.026 | 246,88 |
| 4 | A12.tif | 2.233 | 242,49 |
| 5 | A13-1.tif | 2.300 | 269,14 |
| 6 | A14-2.tif | 1.708 | 204,36 |
| 7 | A8N-A9N.tif | 2.397 | 292,22 |
| 8 | A13.tif | 2.579 | 298,68 |
| 9 | A6P.tif | 1.882 | 192,43 |
| 10 | A11N.tif | 1.896 | 221,16 |
| 11 | A5N-A6N-A7N.tif | 2.576 | 283,77 |
| 12 | A7P-A8P.tif | 2.888 | 357,94 |
| **Total** | **10 ortofotos** | **22.485** | **2.609,07** |

Peso exacto publicado: **2.609.070.793 bytes — 2,609 GB decimales**.
Los diez TIFF originales suman **45.680.647.667 bytes — 45,681 GB**;
permanecen en su carpeta de origen y no se transfirieron al servidor.
El espacio asignado en disco puede diferir del peso de los archivos.

## Visualización

PNG RGBA de 256 × 256, esquema XYZ, niveles 14–21, georreferenciados desde
el CRS del GeoTIFF y reproyectados a EPSG:3857. Se conserva alfa para los
bordes transparentes; no se aplican los colores de clasificación de ambientes.

Las capas aparecen apagadas inicialmente en **Ver Mapas → Capas → Ortomosaicos**.
El buscador, el ojo para centrar y las casillas individuales o de todas las
ortofotos funcionan con el registro existente, sin cambios de interfaz en esta tanda.
Los mapas de ambientes se mantienen por encima al activar ambos temas.

## Comprobaciones y respaldos

- Conversión y validación local con `preparar_ortofoto.py` y `cargar_ortofoto.py`.
- Cabeceras PNG, dimensiones, coordenadas XYZ y presencia de los ocho niveles.
- Transferencias por SCP verificadas con SHA-256 antes de publicar.
- Respaldo y actualización atómica del registro por cada ortofoto.
- Una tesela de cada nivel por capa descargada desde el dominio público:
  **80 comprobaciones**, comparadas por SHA-256 con sus archivos en producción.
- Conteos y pesos reales del servidor coinciden con los resultados locales.
- Las **142 entradas anteriores** del registro se conservaron idénticas.
- Revisión visual de una tesela de zoom 21 de A7P-A8P. No se realizó una sesión
  visual autenticada en el navegador de producción durante esta tanda.

Registro final: **152 capas**, con **139 mapas de ambientes y 13 ortofotos**.
De esas ortofotos, 12 proceden del inventario de Bloque A y una es la capa
original `tif1`. Todas las ortofotos están seleccionables y apagadas inicialmente.
No se reiniciaron servicios ni se modificó el código de la aplicación.

Respaldo del registro previo a toda la tanda:
`/root/backups/ortofotos-3-12-20261105T002548Z/registro.json`.
En esa misma carpeta quedó `verificacion.json`; una copia está en
[VERIFICACION_3_12.json](VERIFICACION_3_12.json), con límites, fechas, URLs y hashes.
Los respaldos individuales se identifican en `/root/backups/` con el patrón
`ambiente-ortofoto-<lote>-z21-<fechaUTC>`.

Las salidas locales permanecen en `%TEMP%\ortofoto-<lote>-z21`, con `capa.json`
y `proceso.json`. Los GeoTIFF intermedios se eliminaron automáticamente.

Del inventario de 22 TIFF: **12 cargados y 10 pendientes**. El siguiente
es el número **13: A5P.tif**. Los 12 TIFF cargados de esta carpeta suman
**2.910.399.463 bytes de teselas — 2,910 GB**, sin incluir `tif1`.

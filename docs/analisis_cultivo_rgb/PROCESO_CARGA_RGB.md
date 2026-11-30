# Publicacion por lotes de analisis de cultivo rgb

Origen: `F:\NDVI RIO VERDE`. El 2026-11-06 se autorizo publicar los pendientes
tras revisar [la estimacion de espacio](ESTIMACION_RGB.md).

Seleccion: archivos cuyo nombre comienza con `LOTE` y termina en `.rgb.tif`.
Se encontraron 71 rutas; dos corresponden al mismo A2N con identicos pixeles
RGBA, CRS y geotransformacion. Se conserva el A2N ya publicado y se omite su
copia. La tanda comprende **69 imagenes nuevas**, para **70 en la categoria**.
No se suben los TIFF NDVI, el archivo numerico .data, las leyendas ni auxiliares.

## Identificacion de lotes

- `LOTE  A2N/LOTE A2N.rgb.tif` ya existe como
  `ortofoto-analisis-de-cultivo-rgb-z21`: se conserva sin modificar.
- Las dos variantes de B20 tienen geometria diferente: se identifican como
  **B20 satelital** y **B20 recortado**, sin fusionarlas.
- El TIFF llamado `LOTE B16P RECORTADO.rgb.tif` dentro de `LOTE A16P` coincide
  exactamente en dimensiones, CRS y geotransformacion con el NDVI A16P de esa
  carpeta. Se registra como A16P, conservando el nombre original en metadatos.
- Los nuevos identificadores usan `ortofoto-analisis-de-cultivo-rgb-<lote>-z21`.
  El campo `lote` lleva el prefijo de analisis RGB para distinguirlo de una
  ortofoto anterior; `lote_origen` es la etiqueta de busqueda y visualizacion.

Todos usan `tema: ortofoto` (tipo de imagen) y
`categoria: analisis de cultivo rgb` (seccion independiente de la interfaz).
Quedan seleccionables y apagados inicialmente. No requieren otro despliegue
de interfaz ni reinicio. Conservan RGB y alfa, EPSG:3857, PNG XYZ 256 x 256,
niveles 14-21 y la misma interpolacion de las ortofotos existentes.

## Scripts

- `scripts/preparar_cola_cultivo_rgb.py`: convierte/empaqueta un archivo por
  vez. Reutiliza las tres muestras locales completas, verificando el archivo
  de origen antes de ajustar su identificador y metadatos. No publica.
- `scripts/preparar_ortofoto.py`: conversor GDAL ya utilizado para las ortofotos.
- `scripts/empaquetar_ortofoto.py` y `scripts/cargar_ambiente.py`: validacion,
  SHA-256, rechazo de sobrescrituras, respaldo y registro atomico con bloqueo.
- Transporte SFTP y ejecucion SSH con clave del servidor verificada; no se
  guardan contrasenas en archivos ni argumentos de comandos.
- `scripts/verificar_ortofotos_servidor.py --tema ortofoto --categoria "analisis de cultivo rgb"`:
  verifica metadatos, conservacion de entradas anteriores, conteos y pesos.
  Compara una tesela publica por nivel y capa mediante SHA-256. `--capa` se
  utiliza incrementalmente y `--final` vuelve a revisar el conjunto completo.
- `scripts/estado_cultivo_rgb.py`: compara las evidencias con la conversion
  local, actualiza [la lista](LISTA_RGB.md) y elimina solo TAR/scripts locales
  de transporte que ya tienen comprobacion publica. Conserva teselas y metadatos.

Cola local: `%TEMP%\rgb-cultivo-preparados`; paquetes:
`%TEMP%\rgb-cultivo-envios`; log: `%TEMP%\rgb-cultivo-cola.log`.
Las tres muestras conservan sus carpetas `%TEMP%\rgb-estimacion-<lote>-z21`.

Respaldo inicial de las **284 entradas anteriores**, incluyendo el A2N RGB:
`/root/backups/cultivo-rgb-tanda-20261106T202530Z/registro.json`.
Habia 25.252.872.192 bytes libres al empezar, unos 25,25 GB.
Se detiene la publicacion ante un fallo; no se sobrescriben ni se eliminan
carpetas de produccion para forzar un reintento.

Ver [manifiesto de los 69 pendientes](MANIFIESTO_CARGA_RGB.json),
[inventario de origen](INVENTARIO_RGB.json) y
[evidencias publicas de la tanda](VERIFICACION_CARGA_RGB.json).

## Cierre verificado

**69 imagenes nuevas publicadas; 70 mapas en la categoria y 0 pendientes**.
La tanda nueva suma **98.801 teselas y 10.038.167.513 bytes**. Con A2N,
la categoria suma **100.397 teselas y 10.220.406.914 bytes (10,220 GB)**.
Se verificaron 552 respuestas publicas nuevas y ocho de A2N; las 284 entradas
anteriores permanecieron identicas. Registro final: 353 capas.

Ver [resultados detallados](CARGAS_REALIZADAS_RGB.md),
[verificacion completa de la categoria](VERIFICACION_CATEGORIA_RGB.json) y
[resumen final del servidor](RESUMEN_FINAL_RGB.json).

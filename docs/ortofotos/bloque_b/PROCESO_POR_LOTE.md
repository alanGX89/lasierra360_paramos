# Carpeta BLOQUE B: alcance y proceso

Origen: `F:\BLOQUE B`. El usuario confirmó el **2026-11-05** cargar todos
los TIFF de esta carpeta, incluidos los nombres de C, D, E y ER.

Inventario: **48 TIFF**, **303.820.086.915 bytes (303,820 GB)** de originales:
16 de B, 15 de C, 5 de D, 4 de E y 8 de ER. Los auxiliares `.ovr` y `.aux.xml`
no son capas adicionales. Ver [LISTA_ORTOFOTOS.md](LISTA_ORTOFOTOS.md).

Primero se preparó B24-B25-B26 como muestra, el TIFF más liviano de B.
Luego se continúa de menor a mayor peso con los demás archivos. El orden de
publicación puede diferir del número del inventario por esa muestra inicial.
Los nombres compuestos se conservan como una sola imagen.

`preparar_ortofoto.py` identifica el bloque por el prefijo del nombre (B, C,
D, E o ER); `--bloque` permite indicarlo explícitamente. No etiqueta todos
los archivos como B por estar dentro de esta carpeta.

## Conversión, transporte y registro

Se reutiliza [el proceso general](../PROCESO_POR_LOTE.md): fotografía RGB/RGBA,
alfa, CRS del GeoTIFF y reproyección a EPSG:3857, PNG XYZ 256 × 256, niveles 14–21.
Las capas quedan seleccionables y apagadas inicialmente en **Capas → Ortomosaicos**.

Durante la tanda se habilitaron dos hilos para comprimir los GeoTIFF temporales
con LZW. En una muestra real se comprobó que la fotografía RGB/alfa y el resultado
reproyectado son idénticos a los de un hilo. No cambia la resolución ni los colores.
Esta opción está documentada por [GDAL, controlador GeoTIFF](https://gdal.org/en/stable/drivers/raster/gtiff.html#creation-options).

- `preparar_ortofoto.py`: conversión local de una imagen por vez.
- `empaquetar_ortofoto.py`: valida y prepara el paquete y el mismo publicador
  remoto usado por `cargar_ortofoto.py`; por sí solo no conecta ni publica.
- Sesiones OpenSSH/SFTP con clave de host verificada y conexión reutilizada:
  envío del paquete y del script de registro. No se guardan contraseñas.
- Publicador remoto: SHA-256 por bloques, extracción validada, rechazo de
  duplicados de registro, respaldo, prueba HTTP y registro atómico con bloqueo.
- Comprobación pública: una tesela por nivel y capa, comparada por SHA-256
  con el archivo del servidor, además de conteos y pesos.
- `estado_carga_ortofotos.py`: actualiza la lista a partir del reporte de
  comprobación pública. Elimina únicamente el TAR y el script de transporte
  locales de paquetes ya verificados, conservando teselas, metadatos y originales.

La cola se detiene si falla un envío, registro, comprobación o conteo. Si falla
después de mover una carpeta pero antes del registro, revisar antes de reintentar;
no sobrescribir ni borrar automáticamente una carpeta de producción.

## Seguimiento

[VERIFICACION.json](VERIFICACION.json) se actualiza con los archivos efectivamente
verificados. La lista distingue estos archivos de los que solo están preparados.
Los paquetes preparados permanecen temporalmente en `%TEMP%\ortofotos-b-envios`;
las teselas y metadatos, en `%TEMP%\ortofoto-<lote>-z21`.

Registro anterior a toda la tanda: **162 capas** (139 ambientes, 23 ortofotos).
Respaldo: `/root/backups/ortofotos-carpeta-bloque-b-20261105T053851Z/registro.json`.
La comprobación exige conservar idénticas esas 162 entradas anteriores.
Estado final verificado: **210 entradas**, con 139 ambientes y 71 ortofotos.
Los **48 TIFF están cargados y verificados; 0 pendientes**.
Ver [resultados y evidencias finales](CARGAS_REALIZADAS.md).

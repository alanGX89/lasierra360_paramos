# Carga de NDVI Rio Verde

Origen: `F:\NDVI RIO VERDE`. Autorizada el 2026-11-05.

La carpeta contiene 143 TIFF: 142 RGB/RGBA y un Float32 numérico. Los RGB
incluyen fotografías acompañantes y mapas NDVI ya coloreados. Se seleccionan
los nombres `NDVI *.rgb.tif`: 71 archivos, **70 mapas únicos**, después de
comprobar que las dos versiones de A2N tienen píxeles, CRS y transformación
geográfica idénticos. Sus archivos binarios difieren; la comprobación de
duplicidad incluye SHA-256 de todos los píxeles, no solo nombre o tamaño.
Ver [DUPLICADOS.json](DUPLICADOS.json).

Los 70 originales seleccionados suman **9.347.706.587 bytes (9,348 GB)**.
Se conservan los originales, las fotografías acompañantes, los `.aux.xml`,
las leyendas y el NDVI numérico `.data.tif` en su carpeta de origen.
No se publican las fotografías como si fueran NDVI ni se inventa una rampa
para el archivo numérico. La visualización usa los colores RGB ya exportados
por Pix4Dfields y el canal alfa existente.

Hay mapas de unos 5 metros por píxel y mapas de aproximadamente 4 centímetros.
Todos tienen CRS UTM zona 20S. Mostrar hasta zoom 21 permite acercarse, pero
no añade detalle al original. Los colores se mantienen mediante vecino más
cercano tanto en la reproyección como en la pirámide. Se deshabilita la
selección automática de overviews al reproyectar para leer los píxeles del
original. No se recalcula NDVI ni se asignan valores numéricos a los colores.

## Scripts y orden de trabajo

1. `inventariar_ndvi.py`: descubre mapas, comprueba duplicados y crea el
   [manifiesto](MANIFIESTO.json). El inventario completo de los 143 TIFF
   está en [INVENTARIO_ORIGINAL.json](INVENTARIO_ORIGINAL.json).
2. `preparar_ndvi.py`: reutiliza el conversor RGB con tema NDVI; transforma
   a EPSG:3857, conserva alfa y genera PNG XYZ 256 × 256, niveles 14–21.
   Cuando el TIFF ya está organizado por bloques, evita una copia intermedia.
3. `preparar_cola_ndvi.py`: ejecuta una conversión y paquete por vez, de
   menor a mayor peso. Se detiene si falla un proceso.
4. `empaquetar_ndvi.py` y `cargar_ndvi.py`: reutilizan validación y publicación
   con SHA-256, extracción comprobada, rechazo de sobrescrituras, respaldo
   del registro, bloqueo y reemplazo atómico. Empaquetar no publica por sí solo.
5. Transporte por SFTP y ejecución SSH con clave del servidor verificada.
   No se guardan contraseñas en archivos ni scripts.
6. `verificar_ortofotos_servidor.py --tema ndvi`: comprueba las entradas
   anteriores y verifica una tesela pública por nivel y capa mediante SHA-256.
   `--capa` permite comprobación incremental; al cierre se revisa toda la tanda.
7. `estado_ndvi.py`: compara evidencias públicas con los conteos y bytes
   locales y actualiza [LISTA_NDVI.md](LISTA_NDVI.md). Solo marca como cargadas
   las capas publicadas y verificadas.

Preparados locales: `%TEMP%\ndvi-rio-verde\<capa>`.
Paquetes: `%TEMP%\ndvi-envios\<capa>`. Log: `%TEMP%\ndvi-cola.log`.

## Interfaz y resguardo

Se preparó el código primero en el repositorio local. En producción se
comprobó que los archivos anteriores coincidían con la base local, se
respaldaron repositorio y contenedor y se publicó únicamente la sección
**Capas → NDVI**. Incluye buscador, ojo para centrar sin activar, casilla por
lote y activación de todos. Las capas quedan apagadas al abrir el mapa;
el título conserva el lote sin añadir el zoom. NDVI se dibuja encima de los
ortomosaicos y ambientes si se activan simultáneamente.

Se verificaron sintaxis JavaScript, separación de los tres selectores y
contenido servido por HTTP local y público. No se reiniciaron servicios.
El script de despliegue reproducible es [desplegar_interfaz.py](desplegar_interfaz.py).

Respaldo inicial del registro de **213 capas** (139 ambientes, 74 ortofotos):
`/root/backups/ndvi-rio-verde-20261105T162551Z/registro.json`.
En esa carpeta también se guardan las versiones anteriores de la interfaz,
el manifiesto, el verificador y las evidencias de la tanda.

## Resultado final

**70 mapas cargados y verificados; 0 pendientes.** Se publicaron **105.319
teselas y 6.831.330.431 bytes (6,831 GB)**, con **560 comprobaciones públicas**.
Las 213 entradas anteriores permanecen idénticas; el registro final contiene
283 capas: 139 ambientes, 74 ortofotos y 70 NDVI.
Ver [detalle de cargas](CARGAS_REALIZADAS.md) y [resumen final](RESUMEN_FINAL.json).

Al cerrar se eliminan únicamente los TAR y scripts locales de transporte ya
verificados, conservando teselas, `capa.json`, `proceso.json`, `paquete.json`,
documentación y originales. El publicador elimina el TAR remoto al terminar.

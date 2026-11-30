# Ortofotos: conversión y carga por lote

Origen: `F:\BLOQUE A`. Empezar por el menor TIFF y continuar solamente con
los lotes indicados. Ver `LISTA_ORTOFOTOS.md`. Los auxiliares `.ovr` y `.aux.xml`
no se suben como capas adicionales. Los originales se conservan.

## Preparación local

Python/GDAL de QGIS instalado en este equipo:

```powershell
$env:PYTHONHOME = 'C:\Program Files\QGIS 4.2.1\apps\Python312'
$env:PROJ_DATA = 'C:\Program Files\QGIS 4.2.1\share\proj'
$env:GDAL_DATA = 'C:\Program Files\QGIS 4.2.1\apps\gdal\share\gdal'
$pythonOrtofotos = 'C:\Program Files\QGIS 4.2.1\bin\python.exe'

& $pythonOrtofotos scripts/listar_ortofotos.py 'F:\BLOQUE A' --salida docs/ortofotos/LISTA_ORTOFOTOS.md
& $pythonOrtofotos scripts/preparar_ortofoto.py 'F:\BLOQUE A\A4N.tif' "$env:TEMP\ortofoto-A4N-z21"
& $pythonOrtofotos scripts/cargar_ortofoto.py "$env:TEMP\ortofoto-A4N-z21"
# Publicar solamente el lote autorizado, con la clave de host SSH verificada:
& $pythonOrtofotos scripts/cargar_ortofoto.py "$env:TEMP\ortofoto-A4N-z21" --publicar --known-hosts "$env:TEMP\ortofotos_known_hosts"
```

La carpeta de salida debe ser nueva. El ejemplo A4N no debe repetirse si ya
está publicado; revisar `CARGAS_REALIZADAS.md`. Al regenerar la lista, indicar
`--cargado A4N.tif` y los demás archivos efectivamente verificados.
El archivo known_hosts contiene únicamente claves públicas verificadas;
no contiene contraseñas. Si desaparece, volver a verificar la clave del servidor.

## Tratamiento de fotografía

`preparar_ortofoto.py` exige bandas RGB Byte y alfa opcional, con CRS definido.
No usa los colores de clasificación de ambientes. Primero crea un GeoTIFF local
por bloques para evitar lecturas repetidas de filas completas del original.
Reproyecta a EPSG:3857 con bilinear y alfa; genera PNG XYZ 256 × 256, zoom 14–21.
El alfa conserva el contorno transparente. Los intermedios se eliminan al terminar.
La salida conserva `capa.json` y `proceso.json` con origen, resolución y mediciones.
Las etapas de copia por bloques, reproyección y teselado muestran su avance;
el porcentaje corresponde a cada etapa, no al proceso completo.

`cargar_ortofoto.py` reutiliza el publicador de ambientes, validando el tema
ortofoto por separado. Verifica PNG, coordenadas y niveles; transfiere por SCP,
comprueba SHA-256, bloquea y respalda el registro, verifica una tesela HTTP y
registra de forma atómica. Rechaza carpetas y lotes del mismo tema ya registrados.
El SHA-256 del paquete se calcula leyendo por bloques tanto localmente como
en el servidor, para no cargar paquetes grandes completos en memoria.
El publicador requiere Python 3.11 o posterior; esta máquina y el servidor
usan Python 3.12 en el proceso documentado.
No sobrescribe capas ni reinicia servicios. Un fallo después de mover las teselas
puede dejar una carpeta sin registrar: inspeccionarla antes de reintentar.

Las ortofotos se publican como capas seleccionables, apagadas inicialmente,
en **Ver Mapas → Capas → Ortomosaicos**. Hay búsqueda, ojo para centrar sin
activarlas y casillas individuales o para activar todas. La sección de ambientes
tiene su propio buscador y selección independiente. Los ambientes se dibujan
encima de las fotografías aunque estas se activen después.
La capa antigua sin nombre de lote se identifica como **Ortofoto original (tif1)**;
no se le atribuye un lote sin identificar primero su origen.
Las nuevas ortofotos se insertan antes de los ambientes en el registro para
conservar ese orden también al abrir la aplicación por primera vez.
Los archivos de datos se publican en el volumen persistente de Docker;
los scripts y cambios de interfaz se preparan primero en el repositorio local.
Después de esta actualización del selector, cargar más ortofotos solo requiere
publicar teselas y registrar sus metadatos; no requiere cambiar nuevamente el frontend.

## Otras carpetas

La carpeta `F:\BLOQUE B` se completó el 2026-11-05: **48 TIFF cargados y
verificados**, incluidos los nombres de C, D, E y ER. Sus documentos están
separados en [bloque_b](bloque_b/PROCESO_POR_LOTE.md), con su propio inventario,
manifiesto y reporte de comprobaciones. La lista de Bloque A se conserva.

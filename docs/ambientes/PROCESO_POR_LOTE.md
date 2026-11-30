# Mapas de ambientes: trabajo por lote

Origen confirmado: `F:\AMBIENTES\CLASIFICACION`. Trabajar con un TIFF por vez,
en el orden o con el lote indicado por el usuario. Zoom nativo máximo: **21**.
El inventario completo está en `LISTA_AMBIENTES.md` y `inventario.csv`.
El peso corresponde al TIFF original, no al tamaño final de las teselas.

## Herramientas preparadas

- `scripts/listar_ambientes.py`: inventario de TIFF por tamaño; no lee los píxeles.
- `scripts/preparar_ambiente.py`: copia temporal local y conversión de un solo TIFF.
- `scripts/generar_ambientes.py`: GDAL/NumPy, colores de las clases, transparencia,
  reproyección a EPSG:3857, XYZ zoom 14–21 y metadatos de la capa.
- `scripts/cargar_ambiente.py`: valida el resultado sin conexión; con `--publicar`
  transfiere por SCP y registra la nueva capa en producción vía SSH.

No se guardan contraseñas. OpenSSH usa las claves ya configuradas o solicita la
contraseña en la terminal. La clave de host se verifica con la configuración
normal de SSH. La primera conexión puede solicitar aceptar su huella.

## Ejemplo para cuando se indique cargar ER7N

En PowerShell, usando el Python de QGIS instalado en este equipo:

```powershell
$env:PYTHONHOME = 'C:\Program Files\QGIS 4.2.1\apps\Python312'
$env:PROJ_DATA = 'C:\Program Files\QGIS 4.2.1\share\proj'
$env:GDAL_DATA = 'C:\Program Files\QGIS 4.2.1\apps\gdal\share\gdal'
$pythonAmbientes = 'C:\Program Files\QGIS 4.2.1\bin\python.exe'

# Inventario; no convierte ni publica.
& $pythonAmbientes scripts/listar_ambientes.py 'F:\AMBIENTES\CLASIFICACION'

# Convertir solo el lote elegido. La carpeta de salida debe ser nueva.
& $pythonAmbientes scripts/preparar_ambiente.py 'F:\AMBIENTES\CLASIFICACION\CLAS ER7N.tif' "$env:TEMP\ambiente-ER7N-z21"

# Revisar localmente los metadatos y las cabeceras de las teselas.
& $pythonAmbientes scripts/cargar_ambiente.py "$env:TEMP\ambiente-ER7N-z21"

# Publicar solo cuando corresponda cargar ese lote.
& $pythonAmbientes scripts/cargar_ambiente.py "$env:TEMP\ambiente-ER7N-z21" --publicar
```

El nombre se toma del archivo quitando el prefijo `CLAS `; no se corrigen ni
fusionan nombres ambiguos automáticamente. `--lote` permite indicar el nombre
correcto al preparar, por ejemplo si `CLAS 10N.tif` debe identificarse de otra manera.

La publicación conserva las capas existentes, rechaza lotes o carpetas ya
registrados, valida la transferencia por SHA-256, respalda el registro, prueba
una tesela por HTTP y actualiza `registro.json` de forma atómica. No reinicia
servicios. Si falla antes de registrar, la capa no se activa y puede quedar una
carpeta de teselas sin registrar; debe revisarse antes de reintentar.

Las capas aparecen en **Ver Mapas → Capas → Mapas de ambientes**, apagadas
inicialmente. La muestra **A13-1 — Zoom 21** ya existe en producción; no volver
a publicarla sin revisar su registro. El mismo peso no prueba duplicación.
La tanda 112–141 ya se comparó por contenido y clasificación visible: ver
[Revisión de duplicados](REVISION_DUPLICADOS_112_141.md) y su archivo de pruebas.

La conversión y validación se probaron con un TIFF sintético pequeño. El
2026-11-04 se publicaron los lotes 1–5 (ER7N, A11P, ER10P, B25 y ER3N)
mediante el código de carga remota; se verificaron sus teselas por el dominio
público y se confirmó que las entradas anteriores del registro se conservaron.
El detalle está en `CARGAS_REALIZADAS.md`.

## Buscar y ubicar un lote

En **Ver Mapas → Capas → Mapas de ambientes**, el buscador filtra únicamente
los nombres de estas capas. No cambia cuáles están activadas. Se puede buscar
sin distinguir mayúsculas, espacios o guiones (por ejemplo, `a13 1`).

El botón de **ojo** encuadra el lote usando los límites geográficos de su TIFF,
sin activar su mapa de ambientes. La casilla de cada lote sigue controlando la
visibilidad de la capa. **Enter** centra una coincidencia exacta o un único
resultado; si hay varios candidatos, se elige el ojo del lote deseado.

**Activar todos los lotes** continúa aplicándose a todas las capas registradas,
incluidas las que no aparecen en los resultados de búsqueda actuales. Se puede
limpiar el buscador para volver a ver la lista completa.

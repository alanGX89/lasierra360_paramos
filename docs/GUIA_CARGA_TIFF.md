# Cómo convertir y cargar ortofotos y mapas de ambientes

Sí: se usó **Python con GDAL de QGIS** para convertir los TIFF localmente.
Después se enviaron las teselas mediante OpenSSH (SCP o SFTP) y se ejecutó
un publicador Python en el servidor para registrar cada capa.
Los scripts están en **`scripts/`**, no dentro de las carpetas de documentación.
`docs/ndvi/desplegar_interfaz.py` solo despliega el selector NDVI de la interfaz;
no convierte ni sube TIFF.

## Archivos que debes conservar juntos

| Trabajo | Script de entrada | Dependencia del repositorio |
|---|---|---|
| Listar ortofotos por tamaño | `scripts/listar_ortofotos.py` | Ninguna |
| Convertir una ortofoto | `scripts/preparar_ortofoto.py` | GDAL de QGIS |
| Validar o publicar ortofoto | `scripts/cargar_ortofoto.py` | `cargar_ambiente.py` |
| Listar ambientes por tamaño | `scripts/listar_ambientes.py` | Ninguna |
| Convertir un ambiente | `scripts/preparar_ambiente.py` | `generar_ambientes.py`, GDAL y NumPy |
| Validar o publicar ambiente | `scripts/cargar_ambiente.py` | OpenSSH; Python 3.11+ local y remoto |
| Empaquetar ortofoto para SFTP | `scripts/empaquetar_ortofoto.py` | `cargar_ambiente.py` |

El ZIP de entrega incluye estos archivos y las herramientas de seguimiento
y verificación. Mantén la carpeta `scripts` completa: varios scripts importan
otros archivos de esa misma carpeta. QGIS/GDAL y OpenSSH no están incluidos
en el ZIP; ya están instalados en este equipo.

## 1. Abrir PowerShell y preparar Python

Ejecutar desde la raíz del repositorio. Si usas el ZIP extraído, entra a la
carpeta que contiene `scripts` en vez de usar el primer `Set-Location`.

```powershell
Set-Location 'C:\Users\mauro\Documents\repo_agro\lasierra360_02'
$env:PYTHONHOME = 'C:\Program Files\QGIS 4.2.1\apps\Python312'
$env:PROJ_DATA = 'C:\Program Files\QGIS 4.2.1\share\proj'
$env:GDAL_DATA = 'C:\Program Files\QGIS 4.2.1\apps\gdal\share\gdal'
$pythonMapas = 'C:\Program Files\QGIS 4.2.1\bin\python.exe'
$claveHost = "$env:TEMP\ortofotos_known_hosts"

& $pythonMapas -c "from osgeo import gdal; import numpy; print(gdal.VersionInfo())"
```

Usar este ejecutable, porque el `python` genérico de Windows puede no tener
GDAL. En otro equipo, ajustar las rutas a su instalación de QGIS.

`$claveHost` contiene la clave pública del servidor, sin contraseña. Existe
actualmente en este equipo, pero Windows puede limpiar la carpeta temporal.
Si falta, crear una entrada mediante una conexión SSH y comparar la huella
mostrada con la ya verificada antes de aceptarla:

```powershell
ssh -o StrictHostKeyChecking=ask -o "UserKnownHostsFile=$claveHost" root@76.13.233.243
# Huella ED25519 verificada:
# SHA256:0TRnqAN/esoswQcQKjjXuZhF3r9MF0u8JLKz8ziwp3o
# Dentro del servidor, escribir exit para volver a PowerShell.
```

## 2. Inventariar sin convertir ni subir

Se usan rutas nuevas para conservar los inventarios y estados históricos.

```powershell
& $pythonMapas scripts/listar_ortofotos.py 'F:\BLOQUE A' --salida docs/inventarios_nuevos/ORTOFOTOS_A.md
& $pythonMapas scripts/listar_ambientes.py 'F:\AMBIENTES\CLASIFICACION' --salida docs/inventarios_nuevos/ambientes
```

El listado de ortofotos recorre subcarpetas; el de ambientes lista los TIFF
directamente dentro de la carpeta indicada. No determina duplicados por contenido.
Regenerar una lista no comprueba qué está publicado en el servidor.

## 3. Convertir y subir una ortofoto

Sustituir `TU_LOTE` por un TIFF y lote **nuevos**. A, B y Z ya fueron cargados;
no repetirlos para probar la publicación. La conversión sí puede hacerse localmente.

```powershell
$tifOrto = 'F:\BLOQUE A\TU_LOTE.tif'
$loteOrto = 'TU_LOTE'
$salidaOrto = Join-Path $env:TEMP ('ortofoto-' + [guid]::NewGuid().ToString('N'))

# Convertir; no conecta al servidor.
& $pythonMapas scripts/preparar_ortofoto.py $tifOrto $salidaOrto --lote $loteOrto --bloque A
if ($LASTEXITCODE -ne 0) { throw 'Falló la conversión; revisar la salida.' }

# Validar localmente; todavía no publica.
& $pythonMapas scripts/cargar_ortofoto.py $salidaOrto
if ($LASTEXITCODE -ne 0) { throw 'Falló la validación; revisar antes de publicar.' }

# Este comando sí publica en producción.
& $pythonMapas scripts/cargar_ortofoto.py $salidaOrto --publicar --servidor root@76.13.233.243 --known-hosts $claveHost
```

`--bloque` debe corresponder a la imagen: A, B, C, D, E, ER o Z.
Si el nombre ya permite identificarlo, el conversor puede deducirlo.
Requiere RGB/RGBA Byte y CRS definido. Usa bilinear para la fotografía,
conserva transparencia y genera PNG XYZ de 256 × 256, niveles 14–21.

## 4. Convertir y subir un mapa de ambientes

Este conversor corresponde a los TIFF de **clasificación**, de una banda,
con clases 1/2/3 y la representación rojo/amarillo/verde ya usada en la app.
Para NDVI se usan sus scripts específicos; no usar este conversor para índices continuos.

```powershell
$tifAmbiente = 'F:\AMBIENTES\CLASIFICACION\CLAS TU_LOTE.tif'
$loteAmbiente = 'TU_LOTE'
$salidaAmbiente = Join-Path $env:TEMP ('ambiente-' + [guid]::NewGuid().ToString('N'))

& $pythonMapas scripts/preparar_ambiente.py $tifAmbiente $salidaAmbiente --lote $loteAmbiente
if ($LASTEXITCODE -ne 0) { throw 'Falló la conversión; revisar la salida.' }

& $pythonMapas scripts/cargar_ambiente.py $salidaAmbiente
if ($LASTEXITCODE -ne 0) { throw 'Falló la validación; revisar antes de publicar.' }

# Este comando sí publica en producción.
& $pythonMapas scripts/cargar_ambiente.py $salidaAmbiente --publicar --servidor root@76.13.233.243 --known-hosts $claveHost
```

Si omites `--lote`, se obtiene del nombre quitando `CLAS `.
Usa vecino más cercano para conservar las clases, EPSG:3857 y niveles 14–21.

## 5. Resultado y comprobaciones

La carpeta de salida debe ser nueva. Contiene `capa.json` y una carpeta de
teselas con estructura `nombre/zoom/x/y.png`; las ortofotos también generan
`proceso.json` con mediciones. El servidor recibe metadatos y PNG, no los
TIFF originales ni los intermedios del proceso.

Con `--publicar`, OpenSSH puede pedir la contraseña dos veces: una para SCP
y otra para SSH. Escribirla en la terminal; no ponerla en el script ni en
los argumentos. Una clave SSH ya configurada evita esas solicitudes.

El publicador comprueba SHA-256 del paquete, rechaza capas existentes,
respalda el registro y lo actualiza con bloqueo y reemplazo atómico.
Prueba una tesela por HTTP interno. Al terminar muestra `"resultado": "publicado"`.
Si falla, revisar el mensaje antes de reintentar: un fallo posterior al traslado
puede dejar una carpeta de teselas sin registrar. No borrar ni renombrar
automáticamente una capa de producción para forzar otra carga.

Destino de datos: `/var/lib/docker/volumes/lasierra360-rasters/_data/tiles`.
Registro: `registro.json` en esa carpeta. Los respaldos quedan en `/root/backups`.
No hace falta reiniciar servicios. Volver a abrir el visualizador y comprobar
**Capas → Ortomosaicos** o **Capas → Mapas de ambientes**. Las nuevas capas
quedan apagadas hasta activarlas.

## Cómo se hicieron las tandas grandes

Para las tandas grandes de ortofotos se convirtió localmente y se usó
`empaquetar_ortofoto.py` para preparar TAR + `publicar.py` + `paquete.json`.
Se enviaron por una sesión SFTP reutilizada y se ejecutó el mismo publicador
por SSH. Eso evitó iniciar dos conexiones nuevas por lote. Para cargar uno
por vez, los comandos `cargar_*.py --publicar` anteriores son suficientes.

Además de la prueba interna del publicador, se comprobaron teselas públicas
por SHA-256, conservando evidencias en `docs/ortofotos` y `docs/ambientes`.
`verificar_ortofotos_servidor.py` comprueba ortofotos/NDVI con manifiesto y
respaldo inicial; se ejecuta en el servidor y no es necesario para convertir.
`estado_carga_ortofotos.py` actualiza el seguimiento de tandas desde esas
evidencias; no sube archivos. El flujo NDVI está documentado en
`docs/ndvi/PROCESO_POR_LOTE.md`.

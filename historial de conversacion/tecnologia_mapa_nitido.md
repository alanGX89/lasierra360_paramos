# Historial — Mapa de alta resolución (ortofotos nítidas)

> Registro de la conversación sobre cómo mostrar ortofotos de dron en alta
> resolución dentro del mapa de LaSierra360, sin que se trabe el navegador.
> Se deja este archivo para retomar el trabajo exactamente donde quedó.

---

## 1. El problema original

Las ortofotos generadas con Pix4Dfield vienen como **GeoTIFF pesados**
(cientos de MB a varios GB). Se necesitaba poder verlas en el mapa web del
ERP (Leaflet) sin que el navegador se cuelgue, tanto en escritorio como en
tablets de campo.

Se probaron/discutieron varios caminos, en este orden:

1. **GeoTIFF directo** (`georaster` + `georaster-layer-for-leaflet`) — ya
   implementado en `mapas.js` (módulo "Ortofotos"). Problema: la librería
   descarga el archivo **completo** al navegador antes de mostrarlo. No
   sirve para archivos grandes.
2. **PNG + world file (.pgw)** — más liviano de implementar (sin librerías,
   solo `L.imageOverlay`), pero un PNG de una foto RGB es **más pesado**
   que un GeoTIFF bien comprimido (PNG es sin pérdida). Se implementó
   igual como alternativa liviana para casos chicos.
3. **Teselado (tiling)** — la solución real y la que se dejó en curso.
   Cortar la imagen en miles de "teselas" (cuadraditos de 256×256 px)
   organizadas en niveles de zoom, igual que Google Maps. El navegador solo
   pide las teselas visibles en pantalla, nunca la imagen completa.

## 2. Conceptos clave que se explicaron (para no repetir la charla)

- **Tesela = un pedacito recortado de la imagen**, guardado como archivo
  chico e independiente. El "teselado" es cortar toda la imagen en esos
  pedacitos y organizarlos en carpetas por zoom (`{z}/{x}/{y}.png`).
- **La resolución NO se pierde** — al zoom más profundo, la tesela tiene el
  mismo detalle de píxel que la imagen original.
- **El peso TOTAL en disco no baja** (incluso puede subir ~30% por la
  pirámide de zooms) — lo que baja es lo que el navegador descarga **por
  vista**: unos pocos cientos de KB en vez de cientos de MB de una vez.
- **Las teselas, una vez generadas, son independientes del archivo
  original.** El mapa nunca vuelve a tocar el GeoTIFF/PNG fuente — solo
  hace falta subir al servidor la carpeta de teselas resultante.
- **GeoTIFF (idealmente COG) es mejor que PNG como archivo de origen para
  teselar**, no por peso final sino porque:
  - Ya trae la georreferencia incrustada (evita el paso de `gdal_translate
    -a_srs ...`).
  - Un COG está internamente organizado en bloques + miniaturas — GDAL lo
    lee mucho más rápido que un PNG plano al generar teselas.
- **Para una sola ortofoto que cubre TODA la finca** (en vez de una por
  lote): es la arquitectura ideal. Una sola capa de teselas, siempre
  activa, cubre todo — no hace falta ningún selector "qué lote mostrar".
  El costo de ver el mapa es el mismo sin importar si son 50 ha o 2,000 ha,
  porque solo se cargan las teselas visibles.
- **Si en el futuro se registran MUCHAS capas de teselas distintas** (por
  ejemplo, una por lote en vez de un mosaico único), sí hay un problema
  real de rendimiento: hoy TODAS las capas registradas se cargan siempre,
  sin ningún interruptor. Con muchas activas a la vez, el navegador pide
  teselas de todas ellas aunque solo se esté mirando una zona chica. **Esto
  no está resuelto todavía** — la solución pendiente sería un selector en
  el mapa para activar/desactivar cada ortofoto a demanda (ver sección 6).
- **Generar las teselas se puede hacer en cualquier máquina** (no depende
  del servidor de producción) — es cómputo puro. Se puede armar en una PC
  potente aparte y después copiar solo la carpeta resultante al servidor
  por SCP, sin nunca subir el archivo original pesado a producción. Esto
  además libera al VPS (que es modesto) de competir CPU con la app en vivo
  mientras se procesa.

## 3. Decisión de arquitectura (confirmada con el usuario)

- **NO se construye una app de escritorio aparte.** Se evaluaron 3 opciones
  (app de escritorio en Electron+Leaflet, usar QGIS como app de escritorio
  conectado a la misma base de datos, o teselado en la web) y el usuario
  eligió **teselado dentro de la app web**, reutilizando el mismo Leaflet
  que ya usa toda la app.
- **El plan real a futuro:** hacer un solo mosaico georreferenciado de
  **toda la finca (~2,000 ha)** en el software de fotogrametría (Pix4D/
  Agisoft), exportado directo como **GeoTIFF (COG si es posible)** — no
  PNG. El usuario confirmó que sí puede lograr que el software se lo
  entregue así.
- Por ahora se está **probando la tecnología con un solo lote** (el archivo
  `tif1.png` que ya estaba en el servidor) para validar cómo se comporta
  antes de escalar al mosaico completo de la finca.

## 4. Qué se implementó en el repositorio (ya en `main`, pusheado)

Commits relevantes, en orden:

1. `711a120` — Módulo **PNG Georreferenciado** en el editor de mapas: sube
   un PNG + su world file, calcula bounds en el navegador (con conversión
   UTM 20S → WGS84), lo muestra con `L.imageOverlay`. Botón "PNG
   Georreferenciado" en `Editor de Lotes`.
2. `7414001` — Script `src/backend/scripts/registrar_png_georef.js`: hace
   lo mismo que el punto anterior pero desde la terminal del servidor
   (sin pasar por el navegador ni por el límite de subida de nginx). Se
   usó para registrar `tif1.png` (448 MB, 26,284×17,676 px).
3. `92b27a9` — Subir el límite de JSON de Express de 10MB a 25MB (bug
   real de producción: 413 al subir evaluaciones fitosanitarias con varias
   fotos + audio desde la app móvil — no directamente relacionado al mapa,
   pero corregido en la misma sesión).
4. `fdab371` — **La pieza central del teselado:**
   - `src/backend/server.js`: sirve `uploads/tiles/` como estático en
     `/tiles` (cache 30 días).
   - `src/backend/routes/mapasRoutes.js`: `GET /api/mapas/tiles` (lista el
     registro de capas) y `DELETE /api/mapas/tiles/:nombre` (la quita del
     registro, no borra archivos del disco).
   - `src/frontend/js/mapas.js`: `configurarMapa()` ahora llama a
     `_cargarCapasTeselasPermanentes(map)`, que carga **automáticamente**
     todas las capas de teselas registradas cada vez que se abre el mapa
     (Ver Mapas o Editor de Lotes) — **son permanentes**, no hay botón para
     activarlas cada vez.
   - Nuevo script `src/backend/scripts/generar_teselas.js`: dado un PNG +
     world file (+ `--utm` si las coordenadas son UTM 20S), corre
     `gdal_translate` (agrega el SRS) y `gdal2tiles.py` (genera la
     pirámide), calcula los bounds, y actualiza
     `uploads/tiles/registro.json`. **Deliberadamente no toca el
     Dockerfile** — el usuario pidió explícitamente no modificarlo porque
     ya había hecho cambios manuales directo en el servidor. GDAL se
     instala aparte, fuera de este script.

### Registro de capas de teselas (`uploads/tiles/registro.json`)

Formato de cada entrada:
```json
{
  "nombre": "tif1",
  "url": "/tiles/tif1/{z}/{x}/{y}.png",
  "bounds": { "south": ..., "west": ..., "north": ..., "east": ... },
  "minZoom": 14,
  "maxZoom": 21,
  "creado_en": "..."
}
```

## 5. Estado exacto en el que se dejó el trabajo (al pausar)

Se está corriendo en el servidor de producción (`lasierra360-app`) la
generación de teselas para `tif1` (un solo lote, ~52 ha, 26,284×17,676 px,
zoom 14-21). Comandos usados, en orden:

```bash
# 1. Instalar GDAL dentro del contenedor (manual, no en el Dockerfile)
docker exec -u root -it lasierra360-app apk add gdal gdal-tools py3-gdal
docker exec -u root -it lasierra360-app apk add gdal-driver-png   # faltaba el driver de PNG

# 2. Copiar el script al contenedor (la imagen no lo tenía porque se
#    construyó antes de que existiera en el repo — hace falta hasta el
#    próximo `docker compose up -d --build app`)
docker cp src/backend/scripts/generar_teselas.js lasierra360-app:/app/src/backend/scripts/generar_teselas.js

# 3. Lanzarlo DESCONECTADO de la sesión SSH (sobrevive si se corta la conexión)
docker exec -d lasierra360-app sh -c \
  "node src/backend/scripts/generar_teselas.js /app/uploads/rasters/tif1.png /app/uploads/rasters/tif1.pgw tif1 --utm > /tmp/teselas.log 2>&1"
```

**Progreso al momento de pausar:** 117 de ~2,200 teselas estimadas
generadas (el cálculo estimado por nivel de zoom está en la sección 7).
El proceso sigue vivo en el servidor (5 procesos `gdal2tiles.py`: 1
principal + 4 workers por `--processes=4`), **no se detuvo** — el usuario
decidió pausar la sesión de trabajo, no el proceso en sí.

### Comandos para retomar el chequeo de este proceso

```bash
# Ver el log
docker exec lasierra360-app tail -30 /tmp/teselas.log

# Confirmar que el proceso sigue vivo
docker exec lasierra360-app ps aux | grep gdal

# Contar teselas generadas hasta el momento (más confiable que el log)
docker exec lasierra360-app sh -c "find /app/uploads/tiles/tif1 -type f | wc -l"
```

**Importante:** el registro en `registro.json` (y por lo tanto que la capa
aparezca en el mapa) **solo se escribe al final**, cuando `gdal2tiles.py`
termina sin errores. Si el proceso se cortó (por reinicio del servidor,
por ejemplo) sin haber llegado a "✅ Listo" en el log, hay que volver a
lanzar el comando del paso 3 desde cero.

## 6. Pendiente / próximos pasos (para cuando se retome)

En orden de lo más inmediato a lo más a futuro:

1. **Confirmar que `tif1` terminó de teselarse** (buscar `✅ Listo` en el
   log) y verificar visualmente en `Ver Mapas` / `Editor de Lotes` que la
   ortofoto aparece sola, nítida, sin trabarse.
2. **Selector de capas de teselas** (no construido todavía): si a futuro
   se registran varias ortofotos distintas (en vez de un solo mosaico de
   toda la finca), hace falta un control en el mapa para activar/
   desactivar cada una a demanda — hoy todas las registradas se cargan
   siempre, lo cual sería un problema de rendimiento con muchas capas
   simultáneas.
3. **Botón para eliminar una capa de teselas desde la web** (el backend ya
   tiene `DELETE /api/mapas/tiles/:nombre`, pero no hay botón en la UI
   todavía — solo se puede borrar por API/comando).
4. **Camino recomendado a futuro para la finca completa (~2,000 ha):**
   - Generar el mosaico completo en Pix4Dfield/Agisoft, exportado directo
     como GeoTIFF (COG si el software lo permite) — no PNG.
   - Idealmente, correr `gdal_translate` + `gdal2tiles.py` en una PC
     potente aparte del VPS de producción (evita competir CPU con la app
     en vivo, y probablemente sea más rápido).
   - Copiar solo la carpeta de teselas resultante al servidor (por SCP) y
     registrarla — sin subir nunca el mosaico gigante original a
     producción.
5. **Cuando se haga el próximo `docker compose up -d --build app`** por
   cualquier otro motivo, agregar GDAL al `Dockerfile` de forma permanente
   (`apk add gdal gdal-tools py3-gdal gdal-driver-png`) para no depender de
   instalarlo a mano cada vez que se reconstruye la imagen. El usuario
   pidió explícitamente no tocar el Dockerfile en esta sesión — queda como
   decisión suya para cuándo hacerlo.

## 7. Cálculo de referencia (estimación de teselas totales para `tif1`)

Bounds reales de `tif1` (calculados por `registrar_png_georef.js`):
```
south: -16.30419267241151
west:  -63.653107284592345
north: -16.29887989495001
east:  -63.644870699385166
```
Área aproximada: ~880m × ~590m (~52 hectáreas). Estimación de teselas por
nivel de zoom (256×256 px, EPSG:3857):

| Zoom | Teselas aprox. |
|---|---|
| 14 | ~4 |
| 15 | ~4 |
| 16 | ~4 |
| 17 | ~12 |
| 18 | ~35 |
| 19 | ~117 |
| 20 | ~425 |
| 21 | ~1,600 |
| **Total** | **~2,200** |

El zoom 21 (el más fino) concentra ~73% del total — es la fase lenta
("Generating Base Tiles" en el log). El resto de los zooms se generan
mucho más rápido después, porque se arman achicando las teselas del zoom
21 ya generadas, sin volver a leer el archivo original.

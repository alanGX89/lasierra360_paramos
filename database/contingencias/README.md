# Comandos SQL de contingencia — LaSierra360

Operaciones directas sobre la base de producción. Todas se ejecutan **dentro del servidor**
(`ssh root@<servidor>`, carpeta `~/produccion/clientes/ricardo/lasierra360_02`).

Contenedor de base de datos: `lasierra360-db` · Base: `"LaSierra360"` (con comillas, tiene mayúsculas) · Usuario: `postgres`.

```bash
# Forma general — un comando
docker exec -it lasierra360-db psql -U postgres -d "LaSierra360" -c "<SQL>"

# Forma general — un archivo .sql de esta carpeta
docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/contingencias/<archivo>.sql

# Consola interactiva (salir con \q)
docker exec -it lasierra360-db psql -U postgres -d "LaSierra360"
```

> `-P pager=off` evita el `--More--` en resultados largos.
> En PowerShell no funciona `<`; estos comandos son para bash en el servidor.

---

## Antes de cualquier borrado: respaldo

```bash
docker exec lasierra360-db pg_dump -U postgres -d "LaSierra360" -F c -f /tmp/lasierra360_$(date +%Y%m%d_%H%M).dump
docker cp lasierra360-db:/tmp/lasierra360_$(date +%Y%m%d_%H%M).dump ~/backups/
```

Restaurar (sobre una base vacía o con `--clean`):

```bash
docker cp ~/backups/<archivo>.dump lasierra360-db:/tmp/restore.dump
docker exec lasierra360-db pg_restore -U postgres -d "LaSierra360" --clean --if-exists /tmp/restore.dump
```

---

## Mapas y lotes

| Situación | Archivo |
|---|---|
| Borrar **todos** los lotes del mapa (reimportar DXF desde cero) | [`mapas_borrar_lotes.sql`](mapas_borrar_lotes.sql) |
| Ver estado de lotes: cuántos, cuántos con nombre de campo, área total | [`mapas_diagnostico.sql`](mapas_diagnostico.sql) |
| Restaurar un lote dado de baja por error | [`mapas_restaurar_lote.sql`](mapas_restaurar_lote.sql) |

## Usuarios y sesiones

| Situación | Archivo |
|---|---|
| Ver usuarios activos y cuándo cambiaron la contraseña por última vez | [`usuarios_diagnostico.sql`](usuarios_diagnostico.sql) |
| Cerrar todas las sesiones (obliga a re-login) | [`usuarios_cerrar_sesiones.sql`](usuarios_cerrar_sesiones.sql) |
| Cambiar contraseña de un usuario | usar `node --env-file=.env scripts/cambiar-password.js` (hashea con bcrypt) |

## Base de datos completa

| Situación | Archivo |
|---|---|
| Vaciar todos los datos de negocio conservando usuarios y catálogos | [`db_vaciar_conservar_usuarios.sql`](db_vaciar_conservar_usuarios.sql) |
| Radiografía: tablas, filas, FKs entrantes/salientes | [`db_diagnostico_tablas.sql`](db_diagnostico_tablas.sql) |
| Aplicar una migración que ya corrió (todas son idempotentes) | `docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/postgresql/0NN_*.sql` |

## Archivos subidos (fotos, audios, ortofotos, SVG)

Viven en volúmenes Docker, **no** en el contenedor: `lasierra360-uploads` (fotos y audios de
evaluaciones), `lasierra360-rasters` (ortofotos y GeoJSON), `lasierra360-map-imgs` (SVG de mapas).
Sobreviven a `up --build`. Antes del 11-sep-2026 no existían y cada rebuild los borraba.

```bash
docker volume ls | grep lasierra360
docker exec lasierra360-app sh -c 'du -sh /app/public/uploads /app/uploads'
# respaldo de los archivos subidos
docker run --rm -v lasierra360-uploads:/d -v ~/backups:/b alpine tar czf /b/uploads_$(date +%Y%m%d).tgz -C /d .
```

## Transcripción de voz (Whisper)

El backend transcribe las notas de voz de la app con el contenedor `hsware-whisper` que ya corre en el VPS.
Si `WHISPER_API_URL` no está definida, el audio se guarda igual pero **nunca se transcribe** (el log dice
`WHISPER_API_URL no configurada — se omite transcripción`).

Configurar una sola vez, en el servidor:

```bash
# 1. Poner el contenedor de Whisper en la red de LaSierra360
docker network connect lasierra360-network hsware-whisper

# 2. En el .env del proyecto (junto al docker-compose.prod.yml):
#    WHISPER_API_URL=http://hsware-whisper:8000
#    WHISPER_API_KEY=            (vacío si el servicio no pide token)

# 3. Recrear el contenedor de la app para que tome la variable
docker compose -f docker-compose.prod.yml up -d app

# 4. Verificar desde adentro del contenedor
docker exec lasierra360-app wget -qO- http://hsware-whisper:8000/health
docker exec lasierra360-app sh -c 'echo $WHISPER_API_URL'
```

Después de eso, al arrancar (45 s) y cada 30 min el backend transcribe solo las notas pendientes.
También se puede desde la web: Resumen de Análisis → evaluación → **Transcribir ahora**.

| Situación | Comando |
|---|---|
| Ver notas de voz sin transcribir | `SELECT id, lote_nombre, fecha, audio_recomendaciones_url FROM evaluaciones_fitosanitarias WHERE audio_recomendaciones_url IS NOT NULL AND audio_transcripcion IS NULL;` |
| Ver por qué falla | `docker logs lasierra360-app --tail 100 2>&1 \| grep -i transcripcion` |
| Probar el servicio desde la web (logueado) | `GET https://lasierra360.hswaretecnologia.com/api/transcripcion/health` |

## ETL Rio Verde (esquema `etl`)

| Situación | Comando |
|---|---|
| Recargar los Excel (borra y vuelve a llenar `etl.*`, no toca `public`) | `docker exec -i lasierra360-db psql ... < scripts/etl/carga_rio_verde_2026.sql` |
| Ver conciliación de stock | `SELECT * FROM etl.v_stock_conciliacion WHERE abs(diferencia) > 0.01 ORDER BY abs(diferencia) DESC;` |
| Ver lotes de documentos que no existen en el mapa | `SELECT * FROM etl.v_lotes_no_mapeados;` |
| Eliminar el esquema ETL cuando ya no haga falta | `DROP SCHEMA etl CASCADE;` |

---

## Errores frecuentes

| Mensaje | Causa | Solución |
|---|---|---|
| `database "lasierra360" does not exist` | El nombre lleva mayúsculas | Usar `-d "LaSierra360"` con comillas |
| `cannot truncate a table referenced in a foreign key constraint` | Otra tabla apunta a esta | Agregar `CASCADE` al `TRUNCATE` |
| `column "area_ha" does not exist` / `column "activo" does not exist` | Falta aplicar la migración 018 | Ejecutar `018_trazabilidad_siembras.sql` |
| `column "lote_resolucion" does not exist` al subir una evaluación desde el celular | Falta aplicar la migración 019 | Ejecutar `019_evaluaciones_lote_conflicto.sql` |
| `relation "v_tareas_progreso" does not exist` — Asignar Análisis y "Mis Tareas" del celular dan error 500 | Falta aplicar la migración 020 | Ejecutar `020_evaluacion_por_punto.sql` **antes** del `up --build` |
| `column "local_uuid" does not exist` en recorridos, o la vista Trazabilidad da error 500 | Falta aplicar la migración 021 | Ejecutar `021_recorridos_trazabilidad.sql` **antes** del `up --build` |
| `column "recorrido_local_uuid" does not exist` al guardar una evaluación desde el celular | Falta aplicar la migración 022 | Ejecutar `022_evaluaciones_recorrido_libre.sql` **antes** del `up --build` |
| Evaluación marcada "Sin lote asignado" en el Resumen de Análisis | El celular mandó un lote que ya no existe (lotes reimportados) | `SELECT id, lote_nombre, lote_conflicto FROM evaluaciones_fitosanitarias WHERE lote_resolucion = 'sin_lote';` y corregir con `UPDATE ... SET lote_id = <id>, lote_resolucion = 'manual'` |
| `duplicate key value violates unique constraint "uq_lotes_mapa_nombre_activo"` | Dos lotes activos con el mismo nombre (DXF importado dos veces) | `mapas_borrar_lotes.sql` y reimportar |
| `El operador '<' está reservado para uso futuro` | Se ejecutó en PowerShell | Entrar al servidor por `ssh` y correrlo en bash |
| `cannot change name of view column` al aplicar una migración | `CREATE OR REPLACE VIEW` no admite cambiar columnas | La migración debe hacer `DROP VIEW IF EXISTS` antes |

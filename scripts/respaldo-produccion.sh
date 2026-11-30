#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
# Copia de seguridad de PRODUCCIÓN — LaSierra360
# ═══════════════════════════════════════════════════════════════════════════════
#
# Se corre en el servidor (no dentro de un contenedor). Solo LEE: no modifica la
# base ni los archivos. Deja en ~/respaldos/lasierra360/<fecha_hora>/:
#
#   base_completa.dump        toda la base (formato pg_dump -Fc, se restaura con pg_restore)
#   inventario_general.dump   solo las tablas del Inventario General (inv_gral_*),
#                             para recuperarlas por separado sin tocar lo demás
#   uploads.tar.gz            fotos y audios subidos (inventario general, monitoreo…)
#   mapas.tar.gz              imágenes de los mapas
#   resumen.txt               conteos al momento del respaldo, para verificar
#
# Guarda los últimos 14 días. Las ortofotos (volumen lasierra360-rasters) no se
# incluyen por tamaño: agregar --con-ortofotos para sumarlas.
#
# Uso manual (siempre antes de un despliegue o de correr un script de carga):
#   bash scripts/respaldo-produccion.sh
# Uso diario automático (crontab -e), a las 02:00:
#   0 2 * * * bash /root/produccion/clientes/ricardo/lasierra360_02/scripts/respaldo-produccion.sh >> /root/respaldos/lasierra360/respaldo.log 2>&1
#
# Restaurar: ver docs en scripts/RESPALDOS.md. Nunca restaurar directo sobre la
# base de producción sin probar antes en una base aparte.
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail

DB_CONT="lasierra360-db"
APP_CONT="lasierra360-app"
DB_NAME="${DB_NAME:-LaSierra360}"
DB_USER="${DB_USER:-postgres}"
RAIZ="${RESPALDOS_DIR:-$HOME/respaldos/lasierra360}"
DIAS="${RESPALDOS_DIAS:-14}"
CON_ORTOFOTOS=0
[[ "${1:-}" == "--con-ortofotos" ]] && CON_ORTOFOTOS=1

FECHA="$(TZ=America/La_Paz date +%Y-%m-%d_%H%M)"
DEST="$RAIZ/$FECHA"

for c in "$DB_CONT" "$APP_CONT"; do
    if [[ "$(docker inspect -f '{{.State.Running}}' "$c" 2>/dev/null)" != "true" ]]; then
        echo "✗ El contenedor $c no está corriendo: no se hizo el respaldo." >&2
        exit 1
    fi
done

mkdir -p "$DEST"
echo "== Respaldo $FECHA → $DEST"

# 1. Base completa y, aparte, el Inventario General
docker exec "$DB_CONT" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$DEST/base_completa.dump"
docker exec "$DB_CONT" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc -t 'inv_gral_*' > "$DEST/inventario_general.dump"

# Comprobar que los archivos se pueden leer (si el dump quedó cortado, pg_restore falla)
for f in base_completa inventario_general; do
    docker exec -i "$DB_CONT" pg_restore --list < "$DEST/$f.dump" > /dev/null
done

# 2. Archivos subidos (fotos, audios) e imágenes de mapas, leídos desde la app
docker exec "$APP_CONT" tar czf - -C /app/public/uploads . > "$DEST/uploads.tar.gz"
docker exec "$APP_CONT" tar czf - -C /app/src/modules/mapas/mapa-interactivo/public/img . > "$DEST/mapas.tar.gz"
if [[ $CON_ORTOFOTOS -eq 1 ]]; then
    docker exec "$APP_CONT" tar czf - -C /app/uploads . > "$DEST/ortofotos.tar.gz"
fi

# 3. Resumen para verificar después
{
    echo "Respaldo $FECHA (hora de Bolivia) — base $DB_NAME"
    docker exec "$DB_CONT" psql -U "$DB_USER" -d "$DB_NAME" -At -F ' : ' -c "
        SELECT 'inventario general · ítems',   count(*) FROM inv_gral_items
        UNION ALL SELECT 'inventario general · fotos',  count(*) FROM inv_gral_fotos
        UNION ALL SELECT 'inventario general · historial', count(*) FROM inv_gral_movimientos
        UNION ALL SELECT 'agroquímicos · productos',   count(*) FROM productos
        UNION ALL SELECT 'agroquímicos · movimientos', count(*) FROM movimientos_inventario
        UNION ALL SELECT 'órdenes de aplicación',      count(*) FROM ordenes
        UNION ALL SELECT 'usuarios',                   count(*) FROM usuarios"
    echo "Archivos:"
    (cd "$DEST" && ls -la --time-style=+%H:%M *.dump *.tar.gz | awk '{print "  " $NF " · " $5 " bytes"}')
} > "$DEST/resumen.txt"
cat "$DEST/resumen.txt"

# 4. Borrar respaldos de más de $DIAS días (solo carpetas con formato de fecha)
find "$RAIZ" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??_????' -mtime +"$DIAS" -print -exec rm -rf {} + \
    | sed 's/^/  borrado (más de '"$DIAS"' días): /'

echo "✓ Respaldo listo: $DEST ($(du -sh "$DEST" | cut -f1))"

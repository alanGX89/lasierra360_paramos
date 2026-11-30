#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
compose=(docker compose --env-file .env.agroparamo -p agroparamo -f docker-compose.agroparamo.yml)
"${compose[@]}" config --quiet
if [[ -n "$("${compose[@]}" ps --status running -q app)" ]]; then
    echo 'La aplicación está en ejecución. Este procedimiento es solo para el primer arranque fallido.'
    exit 1
fi
"${compose[@]}" exec -T db sh -c 'test "$POSTGRES_DB" = AgroParamo && test "$POSTGRES_USER" = agroparamo && test ! -f "$PGDATA/agroparamo-initialized"'
umask 077
backup_dir="$HOME/backups-agroparamo"
mkdir -p "$backup_dir"
backup_file="$backup_dir/antes-recuperacion-$(date +%Y%m%d-%H%M%S)-$$.dump"
"${compose[@]}" exec -T db pg_dump -U agroparamo -d AgroParamo -Fc > "$backup_file"
echo "Respaldo creado: $backup_file"
# Enviar el script actualizado por stdin: un bind mount de archivo puede conservar el inode anterior.
"${compose[@]}" exec -T db sh -s -- --resume-018 < deploy/agroparamo/90-init.sh
echo 'Inicialización completada. Ahora ejecuta: bash deploy/agroparamo/desplegar.sh'

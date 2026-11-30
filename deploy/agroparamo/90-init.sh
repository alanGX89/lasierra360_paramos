#!/bin/sh
set -eu
# Solo se ejecuta al crear NUESTRA base vacía. Nunca montar sobre otra base.
# No ejecutar seed_ns_*.sql: son datos operativos de otra instalación.
for migration in /schema/[0-9][0-9][0-9]_*.sql; do
    # Las áreas oficiales de La Sierra no corresponden a AgroParamo.
    case "$migration" in */042_areas_reales_lotes.sql) continue ;; esac
    printf 'Aplicando %s\n' "$migration"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$migration"
done
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
UPDATE proyectos_mapa SET nombre = 'AgroParamo', descripcion = 'Cartografía AgroParamo', archivo_svg = '' WHERE id = 1;
SQL
touch "$PGDATA/agroparamo-initialized"

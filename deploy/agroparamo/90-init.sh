#!/bin/sh
set -eu
resume=0
case "${1:-}" in
    '') ;;
    --resume-018)
        # Recuperación puntual de una instalación interrumpida en la 018.
        [ "${POSTGRES_DB:-}" = AgroParamo ] && [ "${POSTGRES_USER:-}" = agroparamo ] || {
            echo 'Recuperación cancelada: esta no es la base de AgroParamo.'; exit 1;
        }
        [ ! -f "$PGDATA/agroparamo-initialized" ] || {
            echo 'La inicialización ya está completa; no se repetirá la recuperación.'; exit 1;
        }
        resume=1
        psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /schema/017_prerrequisitos_app.sql
        ;;
    *) echo 'Argumento no reconocido'; exit 1 ;;
esac
# Solo se ejecuta al crear NUESTRA base vacía. Nunca montar sobre otra base.
# No ejecutar seed_ns_*.sql: son datos operativos de otra instalación.
for migration in /schema/[0-9][0-9][0-9]_*.sql; do
    if [ "$resume" = 1 ]; then
        # Nunca repetir 001_schema.sql: contiene DROP TABLE.
        case "$(basename "$migration")" in 00*|01[0-7]_*) continue ;; esac
    fi
    # Las áreas oficiales de La Sierra no corresponden a AgroParamo.
    case "$migration" in */042_areas_reales_lotes.sql) continue ;; esac
    printf 'Aplicando %s\n' "$migration"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$migration"
done
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
UPDATE proyectos_mapa SET nombre = 'AgroParamo', descripcion = 'Cartografía AgroParamo', archivo_svg = '' WHERE id = 1;
SQL
touch "$PGDATA/agroparamo-initialized"

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v docker >/dev/null
command -v ss >/dev/null
docker compose version >/dev/null
[[ -f .env.agroparamo ]] || { echo 'Falta .env.agroparamo (copiar la plantilla y configurar secretos).'; exit 1; }
compose=(docker compose --env-file .env.agroparamo -p agroparamo -f docker-compose.agroparamo.yml)
"${compose[@]}" config --quiet

# No reutilizar un volumen ajeno que casualmente tenga el mismo nombre.
for volume in pgdata user_uploads cartography map_images; do
    volume_name="agroparamo_${volume}"
    if docker volume inspect "$volume_name" >/dev/null 2>&1; then
        owner=$(docker volume inspect --format '{{ index .Labels "com.docker.compose.project" }}' "$volume_name")
        if [[ "$owner" != 'agroparamo' ]]; then
            echo "El volumen $volume_name no pertenece al proyecto agroparamo. Despliegue cancelado."
            exit 1
        fi
    fi
done

# Un puerto ocupado solo se permite si pertenece a NUESTRA aplicación en marcha.
port_in_use=$(ss -H -ltn 'sport = :3018')
own_app=$("${compose[@]}" ps --status running -q app)
if [[ -n "$port_in_use" && -z "$own_app" ]]; then
    echo 'El puerto 3018 está ocupado. No se inició ni detuvo ningún contenedor.'
    exit 1
fi
echo 'Se desplegará únicamente el proyecto agroparamo en 127.0.0.1:3018.'
"${compose[@]}" up -d --build --wait --wait-timeout 300
"${compose[@]}" ps
curl --fail --silent --show-error http://127.0.0.1:3018/api/health
echo

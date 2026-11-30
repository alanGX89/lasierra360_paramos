#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v openssl >/dev/null
if [[ -e .env.agroparamo ]]; then
    echo '.env.agroparamo ya existe; no se modificaron las credenciales.'
    exit 0
fi
umask 077
# noclobber evita reemplazar credenciales incluso si hay dos ejecuciones.
set -o noclobber
{
    printf 'DB_PASSWORD=%s\n' "$(openssl rand -hex 32)"
    printf 'SESSION_SECRET=%s\n' "$(openssl rand -hex 48)"
    printf 'BOOTSTRAP_ADMIN_USERNAME=admin\n'
    printf 'BOOTSTRAP_ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 24)"
    printf 'SENTINEL_HUB_CLIENT_ID=\nSENTINEL_HUB_CLIENT_SECRET=\n'
} > .env.agroparamo
echo 'Configuración creada con permisos privados. Usuario inicial: admin.'
echo 'Consulta BOOTSTRAP_ADMIN_PASSWORD con nano .env.agroparamo para iniciar sesión.'

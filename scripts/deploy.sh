#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077

# Generar credenciales independientes en la primera instalación.
if [[ ! -e .env.prod ]]; then
    command -v openssl >/dev/null
    temp=$(mktemp .env.prod.XXXXXX)
    trap 'unlink "$temp"' EXIT
    db_password=$(openssl rand -hex 32)
    root_password=$(openssl rand -hex 32)
    jwt_secret=$(openssl rand -hex 48)
    cat > "$temp" <<ENV
MYSQL_DATABASE=mesa_ayuda
MYSQL_USER=itsm
MYSQL_PASSWORD=$db_password
MYSQL_ROOT_PASSWORD=$root_password
JWT_SECRET=$jwt_secret
APP_URL=http://localhost:8180
MAIL_ENABLED=false
ENV
    ln "$temp" .env.prod
    echo 'Se creó .env.prod. Guarda una copia segura fuera del repositorio.'
fi

# Usar exclusivamente las variables de la instalación.
unset MYSQL_DATABASE MYSQL_USER MYSQL_PASSWORD MYSQL_ROOT_PASSWORD JWT_SECRET
unset APP_URL MAIL_ENABLED SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD
unset SMTP_SECURE SMTP_REQUIRE_TLS SMTP_FROM
compose=(docker compose -p itsm-prod --env-file .env.prod -f compose.yaml -f compose.prod.yaml)
"${compose[@]}" config --quiet
"${compose[@]}" up -d --build --wait --wait-timeout 300
"${compose[@]}" ps -a

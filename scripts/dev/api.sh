#!/usr/bin/env bash
# Sobe a API local com recarga automática (dotnet watch): salvou um .cs, ela se atualiza.
# Precisa do banco: rode scripts/dev/db.sh antes. A API fica em http://localhost:8080.
# Mudou o modelo do banco? Gere a migration e rode scripts/dev/db.sh de novo.
set -euo pipefail
cd "$(dirname "$0")/../.."

[ -f .dev/banco.env ] || { echo "Banco não preparado. Rode scripts/dev/db.sh primeiro." >&2; exit 1; }
# shellcheck disable=SC1091
. .dev/banco.env

# Chave de assinatura dos tokens: gerada uma vez por máquina e guardada fora do Git.
if [ ! -f .dev/jwt.key ]; then openssl rand -hex 32 > .dev/jwt.key; fi

export ASPNETCORE_ENVIRONMENT=Development
export ASPNETCORE_URLS="http://localhost:${DEV_API_PORT:-8080}"
export ConnectionStrings__Default="$DEV_DB_APP_CONN"
export Jwt__Key="$(cat .dev/jwt.key)"
# Primeiro administrador (criado só se ainda não existir). A senha obriga troca no primeiro login,
# ou rode scripts/dev/seed.mjs para já deixar tudo pronto.
export Bootstrap__Login="${DEV_ADMIN_LOGIN:-admin}"
export Bootstrap__Senha="${DEV_ADMIN_SENHA_INICIAL:-Dev-Senha-1234}"
export Bootstrap__Nome="Administrador (dev)"
# Em desenvolvimento não há limite de tentativas de login atrapalhando os testes.
export RateLimit__Auth__PorMinuto=1000

exec dotnet watch --project backend/src/ClezarERP.Api run --no-launch-profile

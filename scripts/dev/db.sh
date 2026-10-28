#!/usr/bin/env bash
# Prepara o banco de desenvolvimento local e aplica as migrations. Pode rodar quantas vezes quiser.
#
#   scripts/dev/db.sh                 # um container Postgres só para o banco (docker run, sem compose), porta 5433
#   DEV_DB_MODE=local scripts/dev/db.sh   # usa um Postgres que você já tenha (psql no PATH; PGHOST, PGPORT, PGUSER, PGPASSWORD)
#
# O mesmo desenho da produção: o dono do schema roda as migrations e a API conecta com o papel clezar_app,
# que não é superusuário e não ignora RLS. Por isso o isolamento entre empresas funciona também em desenvolvimento.
set -euo pipefail
cd "$(dirname "$0")/../.."

MODO="${DEV_DB_MODE:-docker}"
NOME="clezar-dev-db"
PORTA="${DEV_DB_PORT:-5433}"
SENHA_DONO="${DEV_DB_OWNER_PASSWORD:-dev}"
SENHA_APP="${DEV_DB_APP_PASSWORD:-dev-app}"
mkdir -p .dev

if [ "$MODO" = "docker" ]; then
  command -v docker >/dev/null || { echo "Docker não encontrado. Instale o Docker ou use DEV_DB_MODE=local com um Postgres seu." >&2; exit 1; }
  if ! docker ps -a --format '{{.Names}}' | grep -qx "$NOME"; then
    echo "Criando o container $NOME (Postgres 16, porta $PORTA)..."
    docker run -d --name "$NOME" -p "127.0.0.1:${PORTA}:5432" -e POSTGRES_PASSWORD="$SENHA_DONO" \
      -v clezar-dev-pgdata:/var/lib/postgresql/data postgres:16-alpine >/dev/null
  elif ! docker ps --format '{{.Names}}' | grep -qx "$NOME"; then
    echo "Iniciando o container $NOME..."
    docker start "$NOME" >/dev/null
  fi
  HOST="localhost"; USUARIO="postgres"
  psql_dono() { docker exec -i -e PGPASSWORD="$SENHA_DONO" "$NOME" psql -v ON_ERROR_STOP=1 -U postgres "$@"; }
  # -h 127.0.0.1: o servidor temporário da inicialização do container só escuta no socket local, não em TCP.
  pronto() { docker exec "$NOME" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; }
else
  command -v psql >/dev/null || { echo "psql não encontrado no PATH." >&2; exit 1; }
  HOST="${PGHOST:-localhost}"; PORTA="${PGPORT:-5432}"; USUARIO="${PGUSER:-$(whoami)}"
  SENHA_DONO="${PGPASSWORD:-}"
  psql_dono() { psql -v ON_ERROR_STOP=1 -h "$HOST" -p "$PORTA" -U "$USUARIO" "$@"; }
  pronto() { psql_dono -d postgres -c 'select 1' >/dev/null 2>&1; }
fi

echo -n "Esperando o Postgres"
for _ in $(seq 1 60); do pronto && break; echo -n "."; sleep 1; done
pronto || { echo " não respondeu." >&2; exit 1; }
echo " ok."

existe_banco=$(psql_dono -d postgres -tAc "select 1 from pg_database where datname='clezar'" || true)
[ "$existe_banco" = "1" ] || psql_dono -d postgres -c 'create database clezar' >/dev/null

psql_dono -d clezar >/dev/null <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'clezar_app') THEN
    CREATE ROLE clezar_app LOGIN PASSWORD '${SENHA_APP}' NOSUPERUSER NOBYPASSRLS;
  END IF;
END \$\$;
GRANT USAGE ON SCHEMA public TO clezar_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clezar_app;
SQL

# Conexões gravadas para os outros scripts (a pasta .dev não vai para o Git).
cat > .dev/banco.env <<ENV
DEV_DB_OWNER_CONN="Host=${HOST};Port=${PORTA};Database=clezar;Username=${USUARIO};Password=${SENHA_DONO}"
DEV_DB_APP_CONN="Host=${HOST};Port=${PORTA};Database=clezar;Username=clezar_app;Password=${SENHA_APP}"
ENV

# shellcheck disable=SC1091
. .dev/banco.env
echo "Aplicando migrations..."
ConnectionStrings__Default="$DEV_DB_OWNER_CONN" Jwt__Key="chave-so-para-migrar-0123456789abcdef-0123" \
  dotnet run --project backend/src/ClezarERP.Api -- --migrar 2>&1 | grep -E "Migrations aplicadas|error|Erro|Exception" || true
echo "Banco pronto. Próximo passo: scripts/dev/api.sh"

#!/usr/bin/env bash
# Carrega os dados de exemplo (infra/db/exemplo.sql) num banco JÁ migrado: dev, testes manuais ou homologação.
# Só carrega se o banco ainda não tem nenhuma empresa (assim não duplica nem mistura com dados de verdade).
#
# Sem argumento, usa o Postgres de dev do compose (infra/compose.dev.yaml). Para outro banco, passe a URL do DONO do schema:
#   scripts/carregar-exemplo.sh postgres://clezar_owner:senha@host:5432/clezar
# NUNCA em produção: o arquivo traz empresas, usuários (admin/admin) e cadastros de mentira.
set -eu
raiz="$(cd "$(dirname "$0")/.." && pwd)"

if [ $# -ge 1 ]; then
  alvo="$1"
  consultar() { psql "$alvo" -v ON_ERROR_STOP=1 -At -c "$1"; }
  carregar() { psql "$alvo" -v ON_ERROR_STOP=1 -q -f "$raiz/infra/db/exemplo.sql"; }
else
  compose=(docker compose -f "$raiz/infra/compose.dev.yaml" exec -T db psql -U clezar_owner -d clezar -v ON_ERROR_STOP=1)
  consultar() { "${compose[@]}" -At -c "$1"; }
  carregar() { "${compose[@]}" -q < "$raiz/infra/db/exemplo.sql"; }
fi

if [ "$(consultar 'select count(*) from empresas')" != "0" ]; then
  echo "[exemplo] O banco já tem empresas: nada a carregar."
  exit 0
fi

carregar
echo "[exemplo] Dados de exemplo carregados (logins no README.dev.md)."

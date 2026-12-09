#!/usr/bin/env bash
# Restaura o dump num Postgres descartável e confere que os dados estão lá. Não toca na produção.
#
# Uso:   scripts/testar-restauracao.sh [arquivo.dump[.enc]]   (sem argumento, o mais recente de ./backups)
# Para arquivos .enc, defina BACKUP_SENHA.
set -euo pipefail

arquivo="${1:-$(ls -t backups/clezar-db-*.dump* 2>/dev/null | head -1)}"
[ -f "$arquivo" ] || { echo "Nenhum dump encontrado." >&2; exit 1; }

nome="clezar-teste-restauracao-$$"
trap 'docker rm -f "$nome" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$nome" -e POSTGRES_USER=clezar_owner -e POSTGRES_PASSWORD=descartavel -e POSTGRES_DB=clezar postgres:16-alpine >/dev/null

# Pela rede (-h): a primeira subida do contêiner só escuta no socket enquanto se prepara.
for _ in $(seq 1 60); do
  docker exec "$nome" pg_isready -h 127.0.0.1 -U clezar_owner -d clezar >/dev/null 2>&1 && break
  sleep 1
done

consultar() { docker exec "$nome" psql -h 127.0.0.1 -U clezar_owner -d clezar -v ON_ERROR_STOP=1 -tAc "$1"; }
consultar "CREATE ROLE clezar_app NOLOGIN" >/dev/null

echo "Restaurando $arquivo..."
if [[ "$arquivo" == *.enc ]]; then openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_SENHA -in "$arquivo"; else cat "$arquivo"; fi |
  docker exec -i "$nome" pg_restore -h 127.0.0.1 -U clezar_owner -d clezar --exit-on-error --no-owner

echo "Registros restaurados:"
total=0
for tabela in $(consultar "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1"); do
  n="$(consultar "SELECT count(*) FROM \"$tabela\"")"
  [ "$n" = "0" ] || printf '  %-36s %s\n' "$tabela" "$n"
  total=$((total + n))
done
[ "$total" -gt 0 ] || { echo "ERRO: o dump restaurou sem nenhum registro." >&2; exit 1; }
echo "Restauração conferida: $total registros."

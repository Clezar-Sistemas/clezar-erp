#!/usr/bin/env bash
# Grava em infra/db/exemplo.sql o conteúdo ATUAL do banco de dev. É assim que o arquivo de exemplo se atualiza: monte os dados
# pelo próprio app, confira e rode este script. Faça isso também quando uma migration mudar tabelas (o teste
# "exemplo.sql carrega no schema atual" avisa quando o arquivo envelheceu).
# Cuidado: vai tudo que está no banco; recomece o banco de dev (down -v) se tiver lixo ou dados que não devem ir.
set -eu
raiz="$(cd "$(dirname "$0")/.." && pwd)"
docker compose -f "$raiz/infra/compose.dev.yaml" exec -T db \
  pg_dump -U clezar_owner -d clezar --data-only --column-inserts --rows-per-insert=100 --disable-triggers --no-owner \
  --exclude-table='public."__EFMigrationsHistory"' --exclude-table=public.refresh_tokens --exclude-table=public.idempotency_records 2>/dev/null \
  | grep -v '^\\restrict\|^\\unrestrict' > "$raiz/infra/db/exemplo.sql"
echo "[exemplo] Gravado em infra/db/exemplo.sql ($(grep -c '^INSERT' "$raiz/infra/db/exemplo.sql") comandos INSERT)."

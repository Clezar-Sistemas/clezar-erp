#!/usr/bin/env bash
# Refaz infra/db/exemplo.sql do zero: cria um banco vazio, sobe a API nele e monta os dados de exemplo PELA API
# (scripts/exemplo/gerar.py), para tudo respeitar as regras de negócio; no fim exporta o banco para o arquivo.
# Usa o Postgres de dev (compose.dev.yaml), num banco à parte (clezar_exemplo): não mexe nos seus dados de dev.
# Rode quando o exemplo envelhecer (uma migration mudou tabelas) ou quando quiser mais dados. Leva alguns minutos.
set -eu
raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz"
banco=clezar_exemplo
porta=5199
db() { docker compose -f infra/compose.dev.yaml exec -T db "$@"; }

echo "[exemplo] Compilando a API..."
dotnet build backend/src/ClezarERP.Api -v q --nologo >/dev/null

echo "[exemplo] Criando o banco $banco..."
db psql -U clezar_owner -d postgres -q -c "drop database if exists $banco" -c "create database $banco" >/dev/null
# O mesmo que infra/db/init-roles.sh faz no banco de dev (as permissões padrão valem por banco): a API conecta como clezar_app.
db psql -U clezar_owner -d $banco -q -v ON_ERROR_STOP=1 <<'SQL'
GRANT USAGE ON SCHEMA public TO clezar_app;
ALTER DEFAULT PRIVILEGES FOR ROLE clezar_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clezar_app;
SQL
export ASPNETCORE_ENVIRONMENT=Development
dono="Host=localhost;Port=5434;Database=$banco;Username=clezar_owner;Password=dev"
ConnectionStrings__Default="$dono" dotnet run --project backend/src/ClezarERP.Api --no-build --no-launch-profile -- --migrar >/dev/null

echo "[exemplo] Subindo a API na porta $porta..."
ConnectionStrings__Default="Host=localhost;Port=5434;Database=$banco;Username=clezar_app;Password=dev-app" \
  ASPNETCORE_URLS="http://localhost:$porta" Bootstrap__Login=admin Bootstrap__Senha=inicial-12345 \
  dotnet run --project backend/src/ClezarERP.Api --no-build --no-launch-profile >/tmp/clezar-exemplo-api.log 2>&1 &
api=$!
trap 'kill $api 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do
  curl -fs "http://localhost:$porta/health" >/dev/null 2>&1 && break
  sleep 1
done

echo "[exemplo] Gerando os dados..."
python3 "$raiz/scripts/exemplo/gerar.py" "http://localhost:$porta"

echo "[exemplo] Fotos de exemplo (endereços do picsum, sem passar pelo armazenamento)..."
db psql -U clezar_owner -d $banco -q -v ON_ERROR_STOP=1 <<'SQL'
insert into produto_imagens (id, empresa_id, produto_id, chave, tipo_do_arquivo, ordem, criado_em, atualizado_em)
select gen_random_uuid(), p.empresa_id, p.id, 'https://picsum.photos/seed/' || p.referencia || '-' || f.n || '/800/1000', 'image/jpeg', f.n, now(), now()
from produtos p
cross join lateral generate_series(0, (ascii(right(p.referencia, 1)) % 3)) as f(n);
-- Os selos também ganham imagem (a mesma regra: o endereço direto vale como chave).
update selos set imagem_chave = 'https://picsum.photos/seed/selo-' || lower(regexp_replace(nome, '[^a-zA-Z0-9]+', '-', 'g')) || '/160/160' where imagem_chave is null;
SQL

kill $api 2>/dev/null || true
echo "[exemplo] Exportando..."
db pg_dump -U clezar_owner -d $banco --data-only --column-inserts --rows-per-insert=100 --disable-triggers --no-owner \
  --exclude-table='public."__EFMigrationsHistory"' --exclude-table=public.refresh_tokens --exclude-table=public.idempotency_records 2>/dev/null | grep -v '^\\restrict\|^\\unrestrict' > infra/db/exemplo.sql
echo "[exemplo] Pronto: infra/db/exemplo.sql ($(grep -c '^INSERT' infra/db/exemplo.sql) comandos INSERT)."

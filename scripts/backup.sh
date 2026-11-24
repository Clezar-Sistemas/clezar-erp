#!/usr/bin/env bash
# Backup de produção: dump do Postgres + volumes `dados` (chaves que decifram os segredos das integrações) e `whatsapp_sessoes`.
#
# Uso:   scripts/backup.sh [pasta-de-destino]        (padrão: ./backups)
# Opções por variável de ambiente:
#   BACKUP_SENHA   se definida, cifra cada arquivo com AES-256 (openssl); sem ela os arquivos saem em claro: guarde-os num lugar seguro.
#   BACKUP_DIAS    quantos dias manter (padrão 14); os mais antigos são apagados.
#   COMPOSE_FILE   caminho do compose (padrão infra/compose.yaml); COMPOSE_ENV com o --env-file (padrão infra/.env).
# Depois de rodar, COPIE a pasta para fora desta máquina (outro disco, nuvem): um backup só no mesmo disco não protege de falha dele.
set -euo pipefail

destino="${1:-backups}"
dias="${BACKUP_DIAS:-14}"
compose_file="${COMPOSE_FILE:-infra/compose.yaml}"
compose_env="${COMPOSE_ENV:-infra/.env}"
projeto="clezar-erp"
carimbo="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$destino"
chmod 700 "$destino"

compose() { docker compose --env-file "$compose_env" -f "$compose_file" "$@"; }

salvar() { # $1 = nome do arquivo; lê o conteúdo da entrada padrão
  local arquivo="$destino/$1"
  if [ -n "${BACKUP_SENHA:-}" ]; then
    openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_SENHA -out "$arquivo.enc"
    echo "$arquivo.enc"
  else
    cat > "$arquivo"
    echo "$arquivo"
  fi
}

echo "Dump do banco..."
compose exec -T db pg_dump -U clezar_owner -d clezar --format=custom | salvar "clezar-db-$carimbo.dump"

for volume in dados whatsapp_sessoes; do
  echo "Volume $volume..."
  docker run --rm -v "${projeto}_${volume}:/origem:ro" alpine tar -C /origem -czf - . | salvar "clezar-$volume-$carimbo.tar.gz"
done

find "$destino" -type f -name 'clezar-*' -mtime "+$dias" -delete
echo "Pronto. Copie '$destino' para fora desta máquina e teste a restauração (docs/backup.md)."

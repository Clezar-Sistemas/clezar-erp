#!/usr/bin/env bash
# Backup de produção: dump do Postgres + volumes `dados` (chaves que decifram os segredos das integrações) e `whatsapp_sessoes`.
#
# Uso:   scripts/backup.sh [pasta-de-destino]        (padrão: ./backups)
# Opções por variável de ambiente:
#   BACKUP_SENHA   se definida, cifra cada arquivo com AES-256 (openssl); sem ela os arquivos saem em claro: guarde-os num lugar seguro.
#   BACKUP_DIAS    quantos dias manter (padrão 14); os mais antigos são apagados.
#   BACKUP_COPIA_PARA  segunda cópia, fora deste disco: uma pasta (disco externo, rede) ou um destino do rclone ("remoto:pasta").
# Depois de rodar, COPIE a pasta para fora desta máquina (outro disco, nuvem): um backup só no mesmo disco não protege de falha dele.
set -euo pipefail

destino="${1:-backups}"
dias="${BACKUP_DIAS:-14}"
projeto="clezar-erp"
carimbo="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$destino"
chmod 700 "$destino"

# Acha o contêiner pelos rótulos do compose: a stack é gerida pelo Portainer, sem arquivo de ambiente neste clone.
db="$(docker ps -q --filter "label=com.docker.compose.project=$projeto" --filter "label=com.docker.compose.service=db")"
[ -n "$db" ] || { echo "ERRO: o banco da stack $projeto não está no ar." >&2; exit 1; }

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
docker exec "$db" pg_dump -U clezar_owner -d clezar --format=custom | salvar "clezar-db-$carimbo.dump"

for volume in dados whatsapp_sessoes; do
  echo "Volume $volume..."
  docker run --rm -v "${projeto}_${volume}:/origem:ro" alpine tar -C /origem -czf - . | salvar "clezar-$volume-$carimbo.tar.gz"
done

find "$destino" -type f -name 'clezar-*' -mtime "+$dias" -delete
copia="${BACKUP_COPIA_PARA:-}"
if [ -z "$copia" ]; then
  echo "AVISO: sem BACKUP_COPIA_PARA, o backup está só nesta máquina."
elif [[ "$copia" == *:* ]]; then
  # Nuvem sem senha mandaria o banco inteiro em claro.
  [ -n "${BACKUP_SENHA:-}" ] || { echo "ERRO: para copiar para a nuvem, defina BACKUP_SENHA." >&2; exit 1; }
  rclone copy "$destino" "$copia" --include "clezar-*-$carimbo.*"
  echo "Cópia enviada para $copia."
else
  # A pasta precisa existir: um disco desconectado não deve virar uma pasta nova neste disco.
  [ -d "$copia" ] || { echo "ERRO: a pasta de cópia '$copia' não existe (o disco está conectado?)." >&2; exit 1; }
  cp "$destino"/clezar-*-"$carimbo".* "$copia"/
  find "$copia" -type f -name 'clezar-*' -mtime "+$dias" -delete
  echo "Cópia gravada em $copia."
fi
echo "Pronto. Confira a restauração com scripts/testar-restauracao.sh (docs/backup.md)."

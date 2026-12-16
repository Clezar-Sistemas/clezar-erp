#!/bin/sh
# Serviço `backup-diario` da stack: um backup por dia e, se houver destino, uma cópia cifrada fora do servidor.
# Sem argumento, fica rodando; com `agora`, faz um backup e termina.
set -eu

pasta=/backups/diario

if [ "${1:-}" != agora ]; then
  mkdir -p "$pasta"
  while true; do
    # A marca só é gravada quando tudo deu certo: falhou, tenta de novo na próxima hora.
    if [ -z "$(find "$pasta" -name .ultimo-sucesso -mmin -1440)" ]; then
      if "$0" agora; then touch "$pasta/.ultimo-sucesso"; else echo "ERRO: o backup diário falhou." >&2; fi
    fi
    sleep 3600
  done
fi

umask 077
mkdir -p "$pasta"
BACKUP_PASTA="$pasta" backup-antes-de-migrar

destino="${BACKUP_COPIA_PARA:-}"
if [ -z "$destino" ]; then
  echo "AVISO: sem BACKUP_COPIA_PARA, o backup fica só neste servidor."
  exit 0
fi
# Fora daqui o banco nunca vai em claro.
[ -n "${BACKUP_SENHA:-}" ] || { echo "ERRO: para copiar para fora, defina BACKUP_SENHA." >&2; exit 1; }

ultimo="$(ls -1t "$pasta"/db-*.dump | head -n 1)"
carimbo="${ultimo##*/db-}"
carimbo="${carimbo%.dump}"
cifrados="$(mktemp -d)"
trap 'rm -rf "$cifrados"' EXIT
# Mesmo formato de scripts/backup.sh: scripts/restaurar-backup.sh abre os dois.
for arquivo in "db-$carimbo.dump" "dados-$carimbo.tar.gz"; do
  openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_SENHA -in "$pasta/$arquivo" -out "$cifrados/clezar-$arquivo.enc"
done
rclone copy "$cifrados" "$destino"
rclone delete "$destino" --min-age "${BACKUP_DIAS:-30}d" --include 'clezar-*'
echo "Cópia $carimbo enviada para $destino."

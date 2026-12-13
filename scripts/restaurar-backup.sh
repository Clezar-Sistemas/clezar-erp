#!/usr/bin/env bash
# Restaura um backup feito por scripts/backup.sh. DESTRUTIVO: substitui o conteúdo do banco ou do volume indicado.
#
# Uso:
#   scripts/restaurar-backup.sh db      <arquivo.dump[.enc]>        # recria o banco `clezar` a partir do dump
#   scripts/restaurar-backup.sh volume  <dados|whatsapp_sessoes> <arquivo.tar.gz[.enc]>
# Para arquivos .enc, defina BACKUP_SENHA. Pare a API e o worker antes (no Portainer) e suba depois.
set -euo pipefail

projeto="clezar-erp"
db="$(docker ps -q --filter "label=com.docker.compose.project=$projeto" --filter "label=com.docker.compose.service=db")"

ler() { # $1 = arquivo; escreve o conteúdo em claro na saída padrão
  if [[ "$1" == *.enc ]]; then openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_SENHA -in "$1"; else cat "$1"; fi
}

confirmar() {
  read -r -p "$1 Digite 'sim' para continuar: " resposta
  [ "$resposta" = "sim" ] || { echo "Cancelado."; exit 1; }
}

case "${1:-}" in
  db)
    arquivo="${2:?informe o arquivo do dump}"
    [ -n "$db" ] || { echo "ERRO: o banco da stack $projeto não está no ar." >&2; exit 1; }
    confirmar "Isto APAGA e recria o banco 'clezar'."
    ler "$arquivo" | docker exec -i "$db" pg_restore -U clezar_owner -d clezar --clean --if-exists --no-owner --role=clezar_owner
    ;;
  volume)
    volume="${2:?informe o volume (dados ou whatsapp_sessoes)}"
    arquivo="${3:?informe o arquivo}"
    confirmar "Isto SUBSTITUI o conteúdo do volume '$volume'."
    ler "$arquivo" | docker run --rm -i -v "${projeto}_${volume}:/destino" alpine sh -c 'rm -rf /destino/* /destino/.[!.]* 2>/dev/null; tar -C /destino -xzf -'
    ;;
  *)
    echo "Uso: $0 db <dump> | volume <dados|whatsapp_sessoes> <tar.gz>" >&2
    exit 1
    ;;
esac
echo "Restauração concluída."

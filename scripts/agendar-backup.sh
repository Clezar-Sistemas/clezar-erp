#!/usr/bin/env bash
# Agenda no cron do mini PC: backup todo dia às 23h e teste de restauração aos domingos. Pode rodar de novo (substitui o agendamento).
#
# Antes, crie infra/backup.env (fica fora do git) com:
#   BACKUP_SENHA='uma frase longa, guardada também fora do mini PC'
#   BACKUP_COPIA_PARA='/mnt/disco-externo/clezar'   # ou 'remoto:clezar' (rclone já configurado)
set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
config="$raiz/infra/backup.env"
[ -f "$config" ] || { echo "Crie $config (veja o começo deste script)." >&2; exit 1; }
chmod 600 "$config"
mkdir -p "$raiz/backups"

marca="# clezar-erp backup"
# O cron roda com um PATH curto, onde o docker e o rclone podem não estar.
base="cd '$raiz' && PATH='$PATH' && set -a && . infra/backup.env && set +a &&"
{
  crontab -l 2>/dev/null | grep -v "$marca" || true
  echo "0 23 * * * $base scripts/backup.sh >> backups/backup.log 2>&1 $marca"
  echo "30 23 * * 0 $base scripts/testar-restauracao.sh >> backups/backup.log 2>&1 $marca"
} | crontab -
echo "Agendado. Confira com 'crontab -l'; o registro fica em backups/backup.log."

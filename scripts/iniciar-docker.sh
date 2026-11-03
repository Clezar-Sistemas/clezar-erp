#!/usr/bin/env bash
# Garante que o Docker está rodando antes de subir o banco de desenvolvimento.
#
# Por que existe: a task `banco-local` roda `docker compose up`, que falha com "Cannot connect to the Docker daemon"
# quando o Docker Desktop está fechado. Aqui, se o daemon não responde, abre o Docker Desktop e espera ficar pronto.
#
# Uso: scripts/iniciar-docker.sh [segundos-de-espera]   (padrão: 120)

set -u
limite="${1:-120}"

if docker info >/dev/null 2>&1; then exit 0; fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker não está instalado (comando 'docker' não encontrado)." >&2
  exit 1
fi

case "$(uname -s)" in
  Darwin) open -ga Docker ;;
  *) echo "Docker não está rodando. Inicie o serviço (ex.: 'sudo systemctl start docker') e tente de novo." >&2; exit 1 ;;
esac

echo "Abrindo o Docker Desktop e esperando o daemon ficar pronto (até ${limite}s)..."
for ((i = 0; i < limite; i++)); do
  if docker info >/dev/null 2>&1; then echo "Docker pronto."; exit 0; fi
  sleep 1
done

echo "O Docker não ficou pronto em ${limite}s. Abra o Docker Desktop manualmente e tente de novo." >&2
exit 1

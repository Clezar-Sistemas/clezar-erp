#!/usr/bin/env bash
# Sobe o worker do WhatsApp no desenvolvimento (é o que o F5 "Worker do WhatsApp" executa; ver README.dev.md).
#
# O worker mora em outro repositório (ADR 0030), por padrão clonado ao lado deste. Aqui só se define o que é do ERP:
# o segredo (o mesmo do launchSettings.json da API) e o endereço dela. Qualquer variável já definida no ambiente vale.

set -eu
raiz="$(cd "$(dirname "$0")/.." && pwd)"
worker="${WHATSAPP_WORKER_PASTA:-$raiz/../whatsapp-worker}"

if [ ! -x "$worker/scripts/dev.sh" ]; then
  echo "[worker] Não achei o worker em $worker. Clone uma vez: gh repo clone CharlesClezar/whatsapp-worker \"$worker\"" >&2
  exit 1
fi

export WORKER_SEGREDO="${WORKER_SEGREDO:-segredo-de-desenvolvimento-do-worker}"
export API_URL="${API_URL:-http://localhost:8080}"
exec "$worker/scripts/dev.sh"

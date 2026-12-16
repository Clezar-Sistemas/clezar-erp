#!/usr/bin/env bash
# Sobe o worker do WhatsApp no desenvolvimento (é o que o F5 "Worker do WhatsApp" executa; ver README.dev.md).
#
# O worker é um serviço central e mora em outro repositório (ADR 0031), por padrão clonado ao lado deste. O `scripts/dev.sh` dele já
# cadastra o ERP com o segredo do launchSettings.json da API. WHATSAPP_WORKER_PASTA muda o lugar.
set -eu
raiz="$(cd "$(dirname "$0")/.." && pwd)"
worker="${WHATSAPP_WORKER_PASTA:-$raiz/../whatsapp-worker}"

if [ ! -x "$worker/scripts/dev.sh" ]; then
  echo "[worker] Não achei o worker em $worker. Clone uma vez: gh repo clone CharlesClezar/whatsapp-worker \"$worker\"" >&2
  exit 1
fi

exec "$worker/scripts/dev.sh"

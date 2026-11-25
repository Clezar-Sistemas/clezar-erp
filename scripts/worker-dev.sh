#!/usr/bin/env bash
# Sobe o worker do WhatsApp no desenvolvimento (é o que o F5 "Worker do WhatsApp" executa; ver README.dev.md).
#
# Preenche as variáveis de desenvolvimento (o segredo é o mesmo do launchSettings.json da API) e, como o npm não baixa o
# Chromium do Puppeteer sozinho, usa um Chrome, Brave ou Chromium já instalado. Qualquer variável já definida no ambiente vale.

set -eu
raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz/whatsapp-worker"

export WORKER_SEGREDO="${WORKER_SEGREDO:-segredo-de-desenvolvimento-do-worker}"
export API_URL="${API_URL:-http://localhost:8080}"
export PORT="${PORT:-3110}"

if [ -z "${CHROMIUM_PATH:-}" ]; then
  for navegador in \
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \
    "/Applications/Chromium.app/Contents/MacOS/Chromium"; do
    if [ -x "$navegador" ]; then
      export CHROMIUM_PATH="$navegador"
      break
    fi
  done
fi
if [ -z "${CHROMIUM_PATH:-}" ]; then
  echo "[worker] Nenhum Chrome/Brave/Chromium encontrado: o QR só aparece se o Chromium do Puppeteer estiver baixado (ver whatsapp-worker/README.md)." >&2
fi

# Um worker antigo desta pasta, que ficou vivo depois de parar a depuração, seguraria a porta. Programas de fora não são tocados.
for pid in $(lsof -ti "tcp:${PORT}" -sTCP:LISTEN 2>/dev/null || true); do
  pasta="$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')"
  if [ "$pasta" = "$raiz/whatsapp-worker" ]; then
    echo "[worker] Encerrando o worker antigo (pid $pid)."
    kill "$pid" 2>/dev/null || true
    for _ in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
    kill -9 "$pid" 2>/dev/null || true
  else
    echo "[worker] A porta ${PORT} está em uso por outro programa (pid $pid)." >&2
    exit 1
  fi
done

# Instala na primeira vez (ou se uma instalação anterior ficou pela metade). Com um navegador já na máquina, não baixa o Chromium.
if [ ! -x node_modules/.bin/tsc ]; then
  if [ -n "${CHROMIUM_PATH:-}" ]; then export PUPPETEER_SKIP_DOWNLOAD=1; fi
  npm ci
fi

npm run build
exec node --enable-source-maps dist/index.js

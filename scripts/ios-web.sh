#!/usr/bin/env bash
# Gera a interface do desktop que o app do iPad mostra (desktop/out/ipad). Rode antes de compilar o app.
set -euo pipefail
cd "$(dirname "$0")/../desktop"
[ -d node_modules ] || npm install
exec npx vite build --config vite.ipad.config.ts

#!/usr/bin/env bash
# Compila o app iOS, abre o simulador, instala e roda (é o que o F5 "iOS (simulador)" executa).
# IOS_SIMULADOR escolhe o aparelho pelo nome (ex.: "iPad Pro 13-inch (M5)"). Sem ele: o iPhone já ligado ou o primeiro da lista.
# CLEZAR_SERVIDOR aponta a API; sem ele, a local de desenvolvimento.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"

lista="$(xcrun simctl list devices available)"
if [ -n "${IOS_SIMULADOR:-}" ]; then
  linha="$(grep -F "    $IOS_SIMULADOR (" <<<"$lista" | head -1 || true)"
else
  linha="$(grep -E '^ +iPhone.*\(Booted\)' <<<"$lista" | head -1 || true)"
  [ -n "$linha" ] || linha="$(grep -E '^ +iPhone' <<<"$lista" | head -1 || true)"
fi
id="$(grep -oE '[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}' <<<"$linha" || true)"
if [ -z "$id" ]; then
  echo "Simulador não encontrado. Disponíveis:" >&2
  echo "$lista" >&2
  exit 1
fi

xcrun simctl bootstatus "$id" -b >/dev/null
# A janela do simulador: Device Hub a partir do Xcode 27, Simulator antes dele.
janela="$DEVELOPER_DIR/../Applications/DeviceHub.app"
[ -d "$janela" ] || janela="$DEVELOPER_DIR/Applications/Simulator.app"
open "$janela"

saida="$raiz/ios/build"
# A configuração é fixa: o esquema pode estar em Release (instalação no aparelho) e aqui se instala o Debug.
xcodebuild -quiet -project "$raiz/ios/ClezarERP.xcodeproj" -scheme ClezarERP -configuration Debug \
  -destination "platform=iOS Simulator,id=$id" -derivedDataPath "$saida" build

xcrun simctl install "$id" "$saida/Build/Products/Debug-iphonesimulator/ClezarERP.app"
SIMCTL_CHILD_CLEZAR_SERVIDOR="${CLEZAR_SERVIDOR:-http://localhost:8080}" \
  exec xcrun simctl launch --console --terminate-running-process "$id" br.com.clezarhub.erp

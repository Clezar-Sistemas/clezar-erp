#!/usr/bin/env bash
# Gera o app desktop neste Mac e publica no servidor (ADR 0028), sem gastar minutos de macOS no GitHub.
#
# Uso: scripts/publicar-app.sh [--sem-enviar]
#
# Precisa estar na main, igual à do GitHub, com o `gh` logado. A versão é 0.1.<número de commits>. Os instaladores vão para um
# Release `app-v<versão>`, e o workflow `app` monta a imagem (em Linux) e atualiza o servidor.
# --sem-enviar: só gera, para conferir; aceita qualquer branch.
set -euo pipefail

enviar=1
case "${1:-}" in
  "") ;;
  --sem-enviar) enviar=0 ;;
  *) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac

raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz"
[ "$(uname -s)" = Darwin ] || { echo "Rode num Mac: a assinatura do app de Mac só sai no macOS." >&2; exit 1; }

sha="$(git rev-parse HEAD)"
if [ "$enviar" -eq 1 ]; then
  # O que vai para o servidor tem de ser o que está no GitHub.
  git fetch -q origin main
  [ "$(git branch --show-current)" = main ] && [ "$sha" = "$(git rev-parse origin/main)" ] && [ -z "$(git status --porcelain)" ] ||
    { echo "Publique a partir da main limpa e igual à do GitHub (git checkout main && git pull)." >&2; exit 1; }
  gh auth status >/dev/null 2>&1 || { echo "Entre no GitHub: gh auth login" >&2; exit 1; }
fi

cd desktop
versao="$(node -p "require('./package.json').version.split('.').slice(0, 2).join('.')").$(git rev-list --count HEAD)"
saida="dist/publicar"
echo "== ClezarERP $versao"

export CSC_IDENTITY_AUTO_DISCOVERY=false
npm ci
npm run typecheck
npm test
npm run build
rm -rf "$saida"
gerar() { npx electron-builder "$@" -c.extraMetadata.version="$versao" -c.directories.output="$saida" --publish never; }
gerar --mac dmg zip --arm64
gerar --win nsis --x64

arquivos=("$saida"/*.dmg "$saida"/*.zip "$saida"/*.exe "$saida"/*.blockmap "$saida"/latest*.yml)
if [ "$enviar" -eq 0 ]; then
  printf '%s\n' "${arquivos[@]}"
  exit 0
fi

gh release create "app-v$versao" "${arquivos[@]}" --target "$sha" --latest=false --title "App $versao" --notes "Instaladores publicados no servidor por scripts/publicar-app.sh."
gh workflow run app.yml -f versao="$versao"
echo "Enviado. Acompanhe em Actions > app; o servidor é atualizado no fim."

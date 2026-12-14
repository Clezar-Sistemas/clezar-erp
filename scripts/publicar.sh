#!/usr/bin/env bash
# Publica a partir deste Mac, sem o GitHub Actions: testa, constrói para o servidor, envia e atualiza a stack (ADR 0028).
#
# Uso: scripts/publicar.sh [--app] [--sem-testes] [--sem-enviar]
#
#   --app         gera o app desktop mesmo que desktop/ não tenha mudado desde a última publicação
#   --sem-testes  pula os testes
#   --sem-enviar  só testa e constrói, para conferir; aceita qualquer branch
#
# Antes da primeira vez: docs/producao.md, "Publicar a partir do Mac".
set -euo pipefail

app=0 testes=1 enviar=1
for arg in "$@"; do
  case "$arg" in
    --app) app=1 ;;
    --sem-testes) testes=0 ;;
    --sem-enviar) enviar=0 ;;
    *) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
  esac
done

raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz"
registro="${REGISTRO:-ghcr.io/clezar-sistemas}"
config="${CLEZAR_CONFIG:-$HOME/.config/clezarerp}"
sha="$(git rev-parse HEAD)"
curto="sha-${sha:0:7}"

passo() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
falhar() { echo "$1" >&2; exit 1; }

[ "$(uname -s)" = Darwin ] || falhar "Rode num Mac: a assinatura do app de Mac só sai no macOS."
docker info >/dev/null 2>&1 || falhar "Abra o Docker."

# Tudo o que impede o envio é conferido antes dos minutos de teste e construção.
if [ "$enviar" -eq 1 ]; then
  git fetch -q origin main
  [ "$(git branch --show-current)" = main ] && [ "$sha" = "$(git rev-parse origin/main)" ] && [ -z "$(git status --porcelain)" ] ||
    falhar "Publique a partir da main limpa e igual à do GitHub (git checkout main && git pull)."
  gh auth status 2>&1 | grep -q 'write:packages' || falhar "Falta a permissão: gh auth refresh -h github.com -s write:packages"
  webhook="$(cat "$config/webhook" 2>/dev/null || true)"
  [[ "$webhook" =~ ^https://[^[:space:]]+/api/stacks/webhooks/[0-9a-f-]+$ ]] ||
    falhar "Guarde o endereço do webhook em $config/webhook (docs/producao.md)."
  gh auth token | docker login ghcr.io -u "$(gh api user -q .login)" --password-stdin >/dev/null
fi

if [ "$testes" -eq 1 ]; then
  passo "Testes do backend"
  (cd backend && dotnet test)
  passo "Testes do worker"
  # O Chrome do Puppeteer não é usado nos testes (nem na imagem, que traz o Chromium do sistema).
  (cd whatsapp-worker && PUPPETEER_SKIP_DOWNLOAD=1 npm ci && npm run typecheck && npm test)
  passo "Testes do desktop"
  (cd desktop && npm ci && npm run typecheck && npm test)
fi

construir() { # nome, pasta
  passo "Imagem $1"
  docker build --platform linux/amd64 -t "$registro/clezarerp-$1:latest" -t "$registro/clezarerp-$1:$curto" "$2"
}
construir api backend
construir db infra/db
construir worker whatsapp-worker

# O app só é refeito quando muda: versão nova faz todo computador baixar e reinstalar.
publicado="$(cat "$config/app-publicado" 2>/dev/null || true)"
if [ -z "$publicado" ] || ! git diff --quiet "$publicado" HEAD -- desktop infra/instaladores 2>/dev/null; then
  app=1
fi

arquivos="$raiz/infra/instaladores/arquivos"
trap 'rm -rf "$arquivos"' EXIT
rm -rf "$arquivos"
mkdir -p "$arquivos"
enviar_app=$app
if [ "$app" -eq 1 ]; then
  cd desktop
  versao="$(node -p "require('./package.json').version.split('.').slice(0, 2).join('.')").$(git rev-list --count HEAD)"
  passo "App $versao"
  [ -d node_modules ] || npm ci
  npm run build
  saida="dist/publicar"
  rm -rf "$saida"
  export CSC_IDENTITY_AUTO_DISCOVERY=false
  gerar() { npx electron-builder "$@" -c.extraMetadata.version="$versao" -c.directories.output="$saida" --publish never; }
  gerar --mac dmg zip --arm64
  gerar --win nsis --x64
  cp "$saida"/*.dmg "$saida"/*.zip "$saida"/*.exe "$saida"/*.blockmap "$saida"/latest*.yml "$arquivos/"
  cd "$raiz"
  construir app infra/instaladores
elif [ "$enviar" -eq 1 ] && ! docker manifest inspect "$registro/clezarerp-app:latest" >/dev/null 2>&1; then
  # A stack pede a imagem do app: sem nenhuma publicada ainda, vai uma vazia.
  construir app infra/instaladores
  enviar_app=1
fi

if [ "$enviar" -eq 0 ]; then
  passo "Pronto, sem enviar"
  exit 0
fi

passo "Enviando"
nomes="api db worker"
[ "$enviar_app" -eq 1 ] && nomes="$nomes app"
for nome in $nomes; do
  docker push "$registro/clezarerp-$nome:latest"
  docker push "$registro/clezarerp-$nome:$curto"
done

passo "Atualizando o servidor"
curl --fail --silent --show-error --max-time 60 -X POST "$webhook"
mkdir -p "$config"
[ "$app" -eq 1 ] && echo "$sha" > "$config/app-publicado"
# Já estão no servidor. Apagados daqui, o Spotlight não oferece as cópias de build no lugar do app instalado.
rm -rf "$raiz/desktop/dist" "$arquivos"
echo "Enviado. O Portainer baixa as imagens e recria os contêineres em alguns minutos."

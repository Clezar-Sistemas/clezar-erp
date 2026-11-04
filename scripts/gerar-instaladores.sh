#!/usr/bin/env bash
# Gera os instaladores do app desktop nesta máquina, para testar sem esperar o CI.
#
# Uso: scripts/gerar-instaladores.sh [alvo...] [--pular-testes]
#
#   mac       .dmg para Mac Intel (x64) e para Apple Silicon (arm64)
#   windows   .exe (instalador NSIS, x64)
#   ios       iPhone/iPad: ainda não existe app iOS no projeto (previsto em Swift, ver ADR 0001). Só avisa.
#   tudo      mac + windows + ios (o ios só avisa)
#
# Sem alvo, gera mac e windows. Os instaladores ficam na pasta executaveis/, na raiz do repositório (fora do git); o resto do
# build (apps desempacotados, blockmaps) fica em desktop/dist/.
#
# Antes de empacotar roda o typecheck e os testes (o mesmo que o CI); --pular-testes salta essa etapa.
#
# Windows no Mac: o .exe sai sem Wine (testado no macOS 26, Apple Silicon). Se falhar, o script segue com os outros alvos e avisa
# no fim. O caminho garantido para o Windows é o CI: crie a tag desktop-v<versão> (ver docs/desktop-release.md), e o workflow gera
# o .exe e o .dmg num rascunho de Release.
#
# Sem Apple Developer Program a assinatura do Mac é ad-hoc: no outro Mac o Gatekeeper avisa na primeira abertura (instruções
# impressas no fim).

set -uo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
desktop="$raiz/desktop"
saida="$raiz/executaveis"
alvos=()
pular_testes=0

for arg in "$@"; do
  case "$arg" in
    mac | windows | ios) alvos+=("$arg") ;;
    tudo) alvos=(mac windows ios) ;;
    --pular-testes) pular_testes=1 ;;
    -h | --help)
      sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Alvo desconhecido: $arg (use mac, windows, ios, tudo ou --pular-testes)" >&2
      exit 2
      ;;
  esac
done
[ ${#alvos[@]} -eq 0 ] && alvos=(mac windows)

passo() { printf '\n\033[1m== %s\033[0m\n' "$1"; }

# --- Pré-requisitos -----------------------------------------------------------------------------------------------------
command -v node >/dev/null || { echo "Node não encontrado: instale o Node 22 ou mais novo." >&2; exit 1; }
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "Node $(node -v) é antigo: o projeto pede Node 22 ou mais novo." >&2
  exit 1
fi

cd "$desktop" || exit 1
versao="$(node -p "require('./package.json').version")"
passo "ClezarERP desktop $versao: ${alvos[*]}"

if [ ! -d node_modules ]; then
  passo "Instalando dependências (npm ci)"
  npm ci || exit 1
fi

if [ "$pular_testes" -eq 0 ]; then
  passo "Typecheck e testes"
  npm run typecheck && npm test || { echo "Typecheck ou testes falharam: nada foi empacotado." >&2; exit 1; }
fi

passo "Compilando o app (electron-vite build)"
npm run build || exit 1

# O CI desliga a busca de certificados; aqui também (a assinatura do Mac é ad-hoc, definida no electron-builder.yml).
export CSC_IDENTITY_AUTO_DISCOVERY=false

resultados=()
falhou=0

registrar() { # alvo, status, detalhe
  resultados+=("$1|$2|$3")
  [ "$2" = "FALHOU" ] && falhou=1
}

empacotar() { # alvo, argumentos do electron-builder
  local alvo="$1"
  shift
  passo "Empacotando: $alvo"
  if npx electron-builder "$@" --publish never; then
    registrar "$alvo" "ok" ""
  else
    registrar "$alvo" "FALHOU" "veja a saída acima"
  fi
}

for alvo in "${alvos[@]}"; do
  case "$alvo" in
    mac)
      # dmg para Intel (x64) e Apple Silicon (arm64); o .zip é só do atualizador e fica para o CI.
      empacotar "mac (Intel e Apple Silicon)" --mac dmg --x64 --arm64
      ;;
    windows)
      empacotar "windows (x64)" --win nsis --x64
      ;;
    ios)
      passo "iPhone/iPad"
      echo "Não há app iOS no projeto ainda: o iPhone/iPad está previsto em Swift (ADR 0001), e este repositório só tem o desktop."
      echo "Quando existir, este alvo chama o xcodebuild aqui."
      registrar "ios" "não existe" "app iOS ainda não foi criado"
      ;;
  esac
done

# --- Resumo -------------------------------------------------------------------------------------------------------------
passo "Resumo"
for r in "${resultados[@]}"; do
  IFS='|' read -r alvo status detalhe <<<"$r"
  printf '  %-30s %s%s\n' "$alvo" "$status" "${detalhe:+ ($detalhe)}"
done

# Só os instaladores vão para a pasta executaveis/ (fora do git); versões antigas ficam lá até você apagar.
mkdir -p "$saida"
for arquivo in "$desktop"/dist/*.dmg "$desktop"/dist/*.exe; do
  [ -e "$arquivo" ] && cp -f "$arquivo" "$saida/"
done

echo
echo "Instaladores em $saida:"
for arquivo in "$saida"/*.dmg "$saida"/*.exe; do
  [ -e "$arquivo" ] && printf '  %6s  %s\n' "$(du -h "$arquivo" | cut -f1)" "$(basename "$arquivo")"
done

if printf '%s\n' "${alvos[@]}" | grep -qx mac; then
  cat <<TXT

No outro Mac (Intel), use o ClezarERP-$versao.dmg, o que não tem sufixo (o -arm64 é para Apple Silicon):
  1. Copie o .dmg (AirDrop, scp pelo Tailscale, pendrive...), abra e arraste o ClezarERP para Aplicativos.
  2. Como não há Apple Developer Program, o Gatekeeper bloqueia a primeira abertura ("não foi possível verificar").
     Libere uma vez, no Terminal do Mac Intel:
       xattr -dr com.apple.quarantine /Applications/ClezarERP.app
     (ou clique com o botão direito no app > Abrir > Abrir).
  3. Na primeira execução o app pede o endereço do servidor (a API do mini PC, pela rede Tailscale).
TXT
fi

exit "$falhou"

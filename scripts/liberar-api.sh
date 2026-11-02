#!/usr/bin/env bash
# Libera a porta da API local (8080) de execuções antigas.
#
# Por que existe: o F5 "API (hot reload)" roda `dotnet watch` num terminal do VS Code. Ao parar a depuração, o VS Code
# fecha o terminal, mas o `dotnet watch` (e a API que ele iniciou) pode continuar vivo, órfão. Ele segue segurando a
# 8080 (e até reinicia a API quando um arquivo muda), e o próximo F5 não sobe porque a porta está ocupada.
#
# Só mexe no que é deste repositório: o `dotnet watch` desta API e quem escuta a porta com o executável desta pasta
# (a API de outro projeto na mesma máquina não é tocada).
#
# Uso: scripts/liberar-api.sh [porta]            libera (padrão: 8080)
#      scripts/liberar-api.sh --simular [porta]  só mostra o que seria encerrado

set -u
simular=0
if [ "${1:-}" = "--simular" ]; then simular=1; shift; fi
porta="${1:-8080}"
raiz="$(cd "$(dirname "$0")/.." && pwd)"
projeto="backend/src/ClezarERP.Api"

alvos=()

encerrar() {
  local pid="$1" motivo="$2"
  if [ "$simular" = 1 ]; then
    echo "encerraria $pid ($motivo): $(ps -o command= -p "$pid" | cut -c1-120)"
  else
    kill "$pid" 2>/dev/null
    alvos+=("$pid")
  fi
}

# 1) os `dotnet watch` órfãos desta API (senão eles reiniciam a API logo depois)
for pid in $(pgrep -f "dotnet-watch.dll.*${projeto}" 2>/dev/null); do
  encerrar "$pid" "dotnet watch"
done

# 2) quem escuta a porta, se for a API desta pasta, e o `dotnet run` que a iniciou
for pid in $(lsof -ti "tcp:${porta}" -sTCP:LISTEN 2>/dev/null); do
  case "$(ps -o command= -p "$pid" 2>/dev/null)" in
    *"${raiz}/backend/"*) ;;
    *) echo "A porta ${porta} está em uso por outro programa (pid ${pid}); não vou encerrá-lo." >&2; continue ;;
  esac
  pai="$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')"
  encerrar "$pid" "API na porta ${porta}"
  if [ -n "$pai" ] && ps -o command= -p "$pai" 2>/dev/null | grep -q "dotnet.* run "; then
    encerrar "$pai" "dotnet run do watch"
  fi
done

# O `dotnet watch` órfão costuma ignorar o pedido educado (SIGTERM): espera um pouco e, a quem sobrar, força.
if [ "$simular" = 0 ] && [ "${#alvos[@]}" -gt 0 ]; then
  for _ in 1 2 3 4 5 6; do
    restantes=0
    for pid in "${alvos[@]}"; do kill -0 "$pid" 2>/dev/null && restantes=1; done
    [ "$restantes" = 0 ] && break
    sleep 0.5
  done
  for pid in "${alvos[@]}"; do kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null; done
  sleep 0.5
fi
exit 0

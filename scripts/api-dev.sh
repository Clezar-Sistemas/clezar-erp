#!/usr/bin/env bash
# Sobe a API do desenvolvimento com hot reload (é o que o F5 "API (hot reload)" executa).
#
# Por que existe: migrar o banco (e carregar os dados de exemplo) e subir o `dotnet watch` rodavam um depois do outro (uns 10 s). Aqui
# rodam juntos: a API leva uns 6 s para ficar de pé, a migração leva 1 s. A task do F5 compila antes (build-api), então as duas usam o mesmo build.
set -eu
raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz"

(
  ASPNETCORE_ENVIRONMENT=Development \
  ConnectionStrings__Default="Host=localhost;Port=5434;Database=clezar;Username=clezar_owner;Password=dev" \
    dotnet run --project backend/src/ClezarERP.Api --no-build --no-launch-profile -- --migrar \
    && scripts/carregar-exemplo.sh \
    || echo "[banco] A migração (ou a carga dos dados de exemplo) falhou: veja o erro acima." >&2
) &

exec dotnet watch run --project backend/src/ClezarERP.Api --launch-profile http

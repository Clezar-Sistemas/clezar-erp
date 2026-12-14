#!/bin/sh
# PR para a main: se o app desktop mudou, a versão do desktop/package.json precisa ser uma ainda não publicada, senão os
# computadores não atualizam.
set -eu
git diff --quiet origin/main...HEAD -- desktop && exit 0
versao="$(node -p 'require("./desktop/package.json").version')"
if git ls-remote --exit-code --tags origin "refs/tags/app-v$versao" >/dev/null 2>&1; then
  echo "O app mudou e a versão $versao já foi publicada: suba a version em desktop/package.json." >&2
  exit 1
fi

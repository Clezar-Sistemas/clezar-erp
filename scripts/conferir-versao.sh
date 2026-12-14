#!/bin/sh
# PR para a main: se o app desktop mudou, a versão do desktop/package.json precisa subir, senão os computadores não atualizam.
set -eu
git diff --quiet origin/main...HEAD -- desktop infra/instaladores && exit 0
antes="$(git show origin/main:desktop/package.json)"
ANTES="$antes" node -e '
  const antes = JSON.parse(process.env.ANTES).version, agora = require("./desktop/package.json").version;
  const n = (v) => v.split(".").map(Number), [a, b] = [n(antes), n(agora)];
  const i = b.findIndex((x, k) => x !== a[k]);
  // Até a 0.1 o número saía da contagem de commits: subir a linha (0.2.0) é o que passa de qualquer uma delas.
  const subiu = i >= 0 && b[i] > a[i];
  if (!subiu) { console.error(`O app mudou: suba a versão em desktop/package.json (main: ${antes}, aqui: ${agora}).`); process.exit(1); }
'

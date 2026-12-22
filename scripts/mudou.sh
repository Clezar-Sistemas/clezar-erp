#!/bin/sh
# Uso: mudou.sh <area> <caminhos...>. Escreve "<area>=true|false" na saída do passo. Na PR para a develop, só é true se algum
# dos caminhos mudou. Em qualquer outra, é sempre true; na dúvida também.
set -eu
area="$1"
shift
rodar=true
if [ "${GITHUB_BASE_REF:-}" = develop ] && git diff --quiet origin/develop...HEAD -- "$@"; then
  rodar=false
fi
echo "$area=$rodar" >> "$GITHUB_OUTPUT"

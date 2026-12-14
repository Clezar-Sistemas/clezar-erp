#!/bin/sh
# Na PR para a develop, só roda o que mudou (os caminhos vêm nos argumentos). Em qualquer outra, roda sempre; na dúvida também.
set -eu
rodar=true
if [ "${GITHUB_BASE_REF:-}" = develop ] && git diff --quiet origin/develop...HEAD -- "$@"; then
  rodar=false
fi
echo "rodar=$rodar" >> "$GITHUB_OUTPUT"

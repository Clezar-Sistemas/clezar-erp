#!/bin/sh
# Ativa os hooks versionados em .githooks (rode uma vez por clone).
git config core.hooksPath .githooks
echo "Hooks ativados: core.hooksPath=.githooks"

# ADR 0029: Executor do GitHub Actions no Mac

## Contexto

Os minutos do plano grátis acabaram no meio do mês, e sem eles não há CI nem atualização do servidor.

## Decisão

Todos os workflows rodam num executor próprio (etiqueta `mac-clezar`) no Mac do desenvolvedor, que não consome minutos.

## Consequências

- Com o Mac desligado, de tampa fechada ou sem o Docker aberto, os jobs esperam na fila ou falham.
- É um executor só: os jobs rodam um de cada vez, e uma PR demora mais.
- Todo código de uma PR, inclusive dependências atualizadas pelo Dependabot, executa no Mac com o usuário do desenvolvedor.
- O servidor é `amd64`: as imagens são geradas com `--platform`, e a da API compila sem emulação.

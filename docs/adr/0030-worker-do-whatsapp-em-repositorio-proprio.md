# ADR 0030: Worker do WhatsApp em repositório próprio

## Contexto

Outros sistemas vão usar WhatsApp. O worker (ADR 0018) não guarda dado de negócio e só fala com o ERP por HTTP.

## Decisão

- O código passa para `CharlesClezar/whatsapp-worker`, que publica `ghcr.io/charlesclezar/whatsapp-worker:X.Y.Z`.
- Cada sistema roda **a sua instância** dessa imagem, com o próprio segredo e `API_URL`. Não há serviço central.
- A stack usa uma versão fixa (`WHATSAPP_WORKER_IMAGEM`); o ERP e o worker são atualizados separadamente.
- O contrato entre os dois está em `docs/contrato.md` do repositório do worker.

## Consequências

- Uma correção do `whatsapp-web.js` vale para todos os sistemas: publica-se uma versão e cada um sobe a sua.
- O CI do ERP deixa de testar e construir o worker.
- Mudança no contrato exige versão nova do worker antes da mudança no ERP.
- O pacote é privado: o token do registro no Portainer precisa ler os pacotes da conta `CharlesClezar`.

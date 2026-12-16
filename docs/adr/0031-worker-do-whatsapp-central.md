# ADR 0031: Worker do WhatsApp como serviço central

## Contexto

Outros sistemas vão usar WhatsApp. O worker (ADR 0018) não guarda dado de negócio e só fala com o ERP por HTTP. Em 16/12/2026 ficou decidido transformá-lo num serviço central, com cadastro de sistemas e painel de consumo.

## Decisão

- O código mora em `CharlesClezar/whatsapp-worker`, que publica `ghcr.io/charlesclezar/whatsapp-worker:X.Y.Z`. O ERP usa a 2.0.0 ou mais nova.
- **Uma instância atende vários sistemas**, na própria stack. A stack do ERP não tem mais o worker.
- O ERP é um sistema cadastrado no painel do worker. A chave dada no cadastro é o valor de `Whatsapp:Worker:Segredo` e vai nas duas direções.
- A API e o worker se falam por uma rede Docker compartilhada (`REDE_DO_WHATSAPP`, padrão `interna`), onde a API atende por `clezarerp-api`.
- O contrato está em `docs/contrato.md` do repositório do worker.

O que o contrato pede do ERP:

- **429** (limite diário): a fila do número espera 15 minutos, sem gastar tentativa.
- **409** (limite de números ou número sem sessão): a mensagem de erro diz o motivo; envio não gasta tentativa.
- **Avisos repetidos ou atrasados** (até 24 h): quem já terminou não muda, e `falhou` repetido não conta de novo.
- **404 faz o worker apagar a sessão**: só é devolvido para número desconhecido. Aviso de mensagem desconhecida é aceito, e API sem configuração responde 503.

## Consequências

- Uma correção do `whatsapp-web.js` vale para todos os sistemas de uma vez.
- O CI do ERP deixa de testar e construir o worker, e o backup do ERP deixa de levar as sessões.
- Mudança no contrato exige versão nova do worker antes da mudança no ERP.
- As sessões da 1.x não são reaproveitadas: em cada número, use **Desconectar** e depois **Conectar** e leia o QR.

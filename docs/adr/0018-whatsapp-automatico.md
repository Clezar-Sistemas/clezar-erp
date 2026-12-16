# 0018 — WhatsApp automático com whatsapp-web.js

> Desde o [ADR 0031](0031-worker-do-whatsapp-central.md) o worker é um serviço central, em repositório e stack próprios: o que este ADR diz sobre onde ele roda e sobre o segredo compartilhado mudou.

**Status:** aceita (substitui o [0009](0009-envio-por-whatsapp-sem-api.md))

## Contexto
O ADR 0009 descartou a automação do WhatsApp Web porque viola os termos do WhatsApp e pode banir o número, e adotou um fluxo semi-manual (o app salvava as fotos numa pasta e abria a conversa; a pessoa arrastava e enviava). Decidimos aceitar esse risco, **só com números secundários** da loja, e **abandonar o fluxo manual**: todo envio de WhatsApp do sistema passa a ser pela fila deste ADR. O código do modo antigo (pasta temporária, `whatsapp://`, `wa.me`) foi removido do app.

## Decisão
- A biblioteca `whatsapp-web.js` roda num **worker Node separado**, no servidor, ao lado da API. Não roda no Electron: a sessão precisa sobreviver ao fechamento do app e não pode depender de cada computador.
- A **API .NET é a dona dos dados**: números (`numeros_de_whatsapp`) e fila (`mensagens_de_whatsapp`), ambos com `empresa_id` e RLS (ADR 0002). O worker não guarda estado de negócio, só a sessão do WhatsApp de cada número.
- A API fala com o worker por `IGatewayDoWhatsapp` (como o fiscal, ADR 0005): os testes usam um gateway fake.
- **Várias empresas, vários números por empresa.** Cada número é uma sessão independente com seu próprio QR.
- **O desktop só ouve**: QR, status e envios chegam por SSE (`GET /api/whatsapp/eventos`). Para comandar (adicionar número, enfileirar mensagem), o desktop usa os endpoints REST normais.

## Fotos
- A mensagem leva texto, fotos ou os dois (até 10 fotos, o limite de um álbum). As fotos são os endereços que a própria API entregou na listagem de produtos, e a API **só aceita as da empresa** (`{empresa}/{32 letras}.{jpg|png|webp}` sob a URL do armazenamento): o worker nunca baixa um endereço qualquer, e uma empresa não manda foto de outra.
- O worker baixa as fotos antes de enviar qualquer coisa (só `https:` ou a própria API, sem redirecionamento, JPEG/PNG/WebP, até 10 MB). Se uma não baixar, nada é enviado e a mensagem pode tentar de novo.
- Envio em partes: o texto e depois cada foto, cada parte com o seu "digitando" e a sua espera de 1 a 7 s. Se o texto foi e uma foto falhou, o aviso é `parcial`: a mensagem fica `Falhou` **sem nova tentativa**, para não repetir o que o cliente já recebeu.

## Fila e proteção contra banimento
- Uma fila **por número**, processada em série: um número nunca envia duas mensagens ao mesmo tempo.
- Antes de cada envio, o worker espera um tempo **aleatório de 1 a 7 segundos** e dispara o estado "digitando" (`sendStateTyping`) para parecer uma pessoa escrevendo.
- A ordem de envio por contato é garantida: enquanto uma mensagem espera nova tentativa, as seguintes para o mesmo contato esperam com ela, sem gastar tentativas.
- **Não há limite diário** de mensagens por número (havia; foi removido em 2026-11-25). Volume alto num número aumenta o risco de banimento, e o controle fica com a loja.
- Mensagem que falha volta para a fila até um número máximo de tentativas; depois fica como `Falhou`, com o motivo.

## Como a fila anda
1. A mensagem entra no banco como `Pendente` (`POST /api/whatsapp/mensagens`). Se o número está conectado, a API já despacha.
2. A API entrega ao worker só um **lote de 10** por número (`Enviando`): o worker guarda a fila em memória, então o que está em andamento é o que se perderia num reinício dele.
3. O worker avisa cada resultado em `/api/interno/whatsapp/eventos` (`enviada` ou `falhou`), e cada aviso abre vaga para o próximo lote.
4. `falhou` volta a fila com espera crescente (1, 2 min...) e desiste na 3ª tentativa. Worker **fora do ar** não gasta tentativa: a mensagem só espera 30 s.
5. Uma **varredura** a cada 30 s, por empresa ativa, cobre o que o evento perdeu: devolve à fila o envio preso há mais de 10 min (worker reiniciado) e despacha o que esperava o número conectar. Só roda com o worker configurado.
6. O worker nunca envia duas vezes o mesmo `mensagemId`: repetição só reconfirma.

## Segurança
- A empresa vem sempre da sessão autenticada. O worker só aceita chamadas da API, com segredo compartilhado, e as chamadas dele para a API (eventos) usam o mesmo segredo e informam a empresa do número, que a API confere no banco.
- O QR code é um segredo de login: só viaja pelo SSE da própria empresa e nunca é gravado nem logado.

## Produção
O worker é um serviço opcional do `infra/compose.yaml` (perfil `whatsapp`), em contêiner próprio (Node + Chromium do Debian), sem porta publicada, sem root e com limite de memória; as sessões ficam num volume. Como ligar: ver o README do worker.

## Consequências
- Quem envia escolhe o número (entre os conectados) no próprio diálogo de envio; sem número conectado, o envio é bloqueado com o motivo. A falha, que acontece depois do diálogo fechar, aparece como aviso em qualquer tela e na lista "Últimas mensagens" das configurações.
- Infraestrutura nova: o servidor precisa de Node e Chromium, e cada número conectado usa na ordem de algumas centenas de MB de RAM (medir antes de dimensionar).
- O WhatsApp muda o Web com frequência e a biblioteca quebra junto: já aconteceu no primeiro teste real (24/11/2026), e o worker usa hoje um commit fixo da `main` com a correção, até sair uma versão publicada. Fixar a versão e testar o QR e o envio antes de qualquer atualização.
- O número pode ser banido mesmo com as proteções. Por isso só números secundários.

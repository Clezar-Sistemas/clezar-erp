# 0019 — Caixa de entrada do WhatsApp

**Status:** aceita (estende o [0018](0018-whatsapp-automatico.md))

## Contexto
O 0018 só enviava. Passamos a atender pelo ERP: ler e responder conversas e saber quem é o contato (cliente, vendas, encomendas).

## Decisão
- O botão do WhatsApp, ao lado da engrenagem, abre a caixa de entrada numa aba: conversas, chat e painel do contato.
- O worker avisa cada mensagem que passa pelo número (`message_create`: recebidas e enviadas, pelo ERP ou pelo celular) em `/api/interno/whatsapp/mensagens`, uma de cada vez por número, com o mesmo segredo dos eventos.
- A API grava em `conversas_de_whatsapp` e `mensagens_das_conversas` (com `empresa_id` e RLS). O id do WhatsApp evita repetição. O desktop é avisado pelo SSE (`conversa`).
- **Responder usa a fila do 0018** (espera e "digitando"). A conversa mostra o que passou pelo WhatsApp e, junto, o que ainda está na fila.
- **Só o que acontecer a partir da conexão**: não importamos histórico.
- **Texto e fotos.** Áudio, vídeo, documento etc. viram um aviso para ver no celular. Grupos, status e canais são ignorados.
- Fotos vão para o armazenamento de imagens ([0008](0008-armazenamento-de-imagens.md)), até 5 MB.
- **Foto de perfil**: quando passa uma mensagem, o worker busca a foto do contato (no máximo uma vez por dia por contato) e a manda junto. A API guarda só a atual, no mesmo armazenamento. Quem não deixa ver a foto fica com as iniciais.
- O contato é ligado ao cliente **e ao revendedor** pelo telefone (com e sem o nono dígito) ou escolhido à mão; a mesma pessoa pode ser os dois.
- O painel do contato lista as vendas, as encomendas (cliente) e as fichas (revendedor), abre a consulta de cada uma sobre a conversa, cadastra o contato com nome e telefone preenchidos e abre venda, encomenda ou ficha nova com ele escolhido (rota `.../nova/{id}`).
- Conversas não entram na auditoria (volume alto e conteúdo pessoal).

## Consequências
- Mensagem que passa com a API fora do ar por mais que as novas tentativas do worker, ou com o worker desligado, pode não aparecer no ERP (continua no celular).
- Foto recebida de cliente fica, como as de produto, num endereço público impossível de adivinhar. Se precisar de privacidade, o 0008 prevê links assinados.
- Se o contato tirar ou esconder a foto, a última guardada continua: o WhatsApp não distingue isso de uma falha na busca.
- Ainda não há prazo para apagar conversas antigas: o banco e o armazenamento crescem com o uso.
- Responder pelo ERP só para números do Brasil (a fila completa o 55).

# 0009 — Envio de fotos por WhatsApp sem API

**Status:** substituída pelo [0018](0018-whatsapp-automatico.md). O envio manual (pasta de fotos + conversa aberta) foi removido do app; este texto fica só como histórico da decisão.

## Decisão
O envio de fotos de produto ao cliente **não usa API do WhatsApp** (gratuito, sem conta Meta Business, sem risco de banimento). O WhatsApp não deixa nenhum programa anexar arquivos sozinho, então o fluxo é semi-manual:

1. A pessoa marca os produtos na grade (caixa na primeira coluna), clica em "Enviar no WhatsApp" e escolhe o cliente.
2. O processo principal do Electron baixa as fotos para uma pasta temporária própria (`clezar-whatsapp`, dentro da temporária do sistema), com os nomes na ordem da seleção.
3. Abre a pasta no gerenciador de arquivos do sistema (`shell.openPath`: Explorer, Finder...) e, por último, a conversa do cliente, com a mensagem já escrita. A conversa abre direto no aplicativo do WhatsApp (`whatsapp://send?phone=<DDI+telefone>&text=...`, `shell.openExternal`); sem o aplicativo instalado, cai no `https://wa.me/...`, que abre no navegador (WhatsApp Web).
4. A pessoa arrasta as fotos para a conversa e envia. Vale para várias fotos de uma vez.

Funciona igual no Windows e no macOS: só `shell`, `path` e `os.tmpdir` (nada específico de um sistema), e nomes de arquivo sem os caracteres proibidos em qualquer um deles.

## Segurança
- O renderer não escolhe o que o processo principal baixa: só `https:` ou o servidor do ClezarERP configurado, no máximo 30 fotos, 10 MB cada e só `image/*`.
- `openExternal` só aceita `whatsapp://send?` e `https://wa.me/`.
- O app só cria e apaga o que está em `clezar-whatsapp/envio-*`.

## Limpeza da pasta
As fotos ficam no máximo **1 hora**: o app apaga ao abrir e de 10 em 10 minutos o que passou disso, apaga o envio anterior ao gerar um novo e apaga tudo ao fechar. Não apaga logo depois de enviar: o app não sabe quando a pessoa terminou de arrastar.

## Alternativas descartadas
- **API oficial (Cloud API):** envia sozinha, mas exige conta Meta Business, número dedicado e modelos aprovados, com custo por conversa.
- **Automação do WhatsApp Web (`whatsapp-web.js`, Baileys):** gratuita e automática, mas viola os termos do WhatsApp e pode banir o número da loja. Só valeria com número secundário.

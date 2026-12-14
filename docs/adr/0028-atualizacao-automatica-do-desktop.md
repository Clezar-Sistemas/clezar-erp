# ADR 0028: Atualização automática do app desktop

## Contexto

O repositório é privado, e o app já consulta `<servidor>/updates`. Faltava publicar os instaladores sem cópia manual e
atualizar o app no macOS, que não tem assinatura da Apple (o atualizador do Electron recusa apps sem ela).

## Decisão

- O app é gerado num Mac por `scripts/publicar-app.sh`, com a versão `0.1.<número de commits>`, e enviado a um Release.
  O workflow `app`, em Linux, monta a imagem `clezarerp-app`, e o passo `instaladores` da stack copia os arquivos para
  `/updates`. Não há credencial nova. Gerar no CI foi descartado pelo custo dos minutos de macOS.
- A imagem do app tem etiqueta própria (`APP_IMAGEM_VERSAO`, padrão `latest`), independente de `VERSAO`.
- No macOS, o app usa um atualizador próprio: baixa o `.zip`, confere o `sha512` e o identificador do pacote, e um
  script troca o app depois que ele fecha. No Windows segue o `electron-updater`.

## Consequências

- A integridade é conferida, mas não a autoria: quem controlar o servidor ou o CI consegue entregar um app. Assinar pela
  Apple (US$ 99 por ano) resolve e dispensa o atualizador próprio.
- Sem assinatura estável, o macOS pode pedir a senha do Keychain depois de cada atualização.
- Publicar o app é um passo manual: um merge que muda o desktop não chega aos computadores até o script rodar.
- A troca só funciona com o app numa pasta em que o usuário pode escrever; fora disso ele apenas avisa.

# ADR 0028: Atualização automática do app desktop

## Contexto

O repositório é privado, e o app já consulta `<servidor>/updates`. Faltava publicar os instaladores sem cópia manual e
atualizar o app no macOS, que não tem assinatura da Apple (o atualizador do Electron recusa apps sem ela).

## Decisão

- `scripts/publicar.sh`, num Mac, testa, constrói as imagens para `linux/amd64`, gera o app (a `version` do `desktop/package.json`; até 2026-12-14, `0.1.<número de commits>`)
  numa imagem `clezarerp-app`, envia tudo ao GHCR e chama o webhook. O passo `instaladores` da stack copia os arquivos
  para `/updates`. Não depende dos minutos do GitHub Actions, que acabam no plano grátis.
- A imagem do app tem etiqueta própria (`APP_IMAGEM_VERSAO`, padrão `latest`), independente de `VERSAO`.
- No macOS, o app usa um atualizador próprio: baixa o `.zip`, confere o `sha512` e o identificador do pacote, e um
  script troca o app depois que ele fecha. No Windows segue o `electron-updater`.

## Consequências

- A integridade é conferida, mas não a autoria: quem controlar o servidor ou o CI consegue entregar um app. Assinar pela
  Apple (US$ 99 por ano) resolve e dispensa o atualizador próprio.
- Sem assinatura estável, o macOS pode pedir a senha do Keychain depois de cada atualização.
- No Windows o app instala em Arquivos de Programas para todos os usuários; instalar e atualizar pede o administrador.
- Com o repositório público (2026-12-14) os minutos não acabam, e o workflow `imagens` passou a gerar e publicar o app no
  merge: instaladores num executor macOS, imagem num Linux. O `publicar.sh` fica de reserva.
- A troca só funciona com o app numa pasta em que o usuário pode escrever; fora disso ele apenas avisa.
- A imagem do servidor é compilada no Mac e não roda nele com fidelidade (o emulador quebra o .NET): o primeiro teste em
  `amd64` de uma publicação é o próprio servidor. Se falhar, volte `VERSAO` para o `sha-` anterior.

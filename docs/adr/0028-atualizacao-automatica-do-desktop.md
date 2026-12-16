# ADR 0028: Atualização automática do app desktop

## Contexto

O app precisa ser publicado sem cópia manual e se atualizar no macOS, que não tem assinatura da Apple (o atualizador do
Electron recusa apps sem ela). Até 2026-12-14 o repositório era privado, e os instaladores iam numa imagem para o servidor,
que os servia em `/updates`.

## Decisão

- Com o repositório público, o app é publicado como **GitHub Release** (`app-v<versão>`), e os apps leem
  `releases/latest/download`. O servidor não guarda nem serve instalador.
- O workflow `imagens`, no merge na `main`, gera os instaladores num executor macOS quando a `version` do
  `desktop/package.json` ainda não tem Release. O servidor atualiza em paralelo, sem esperar o app.
- `scripts/publicar.sh`, num Mac, é a reserva para quando o GitHub Actions não puder rodar.
- No macOS, o app usa um atualizador próprio: baixa o `.zip`, confere o `sha512` e o identificador do pacote, e um
  script troca o app depois que ele fecha. No Windows segue o `electron-updater`.

## Consequências

- A integridade é conferida, mas não a autoria: quem controlar o repositório consegue entregar um app. Assinar pela
  Apple (US$ 99 por ano) resolve e dispensa o atualizador próprio.
- Qualquer pessoa consegue baixar o instalador. Ele não traz segredo, e o servidor só responde dentro do Tailscale.
- Se o repositório voltar a ser privado, os apps deixam de se atualizar: seria preciso outro lugar para publicar.
- Sem assinatura estável, o macOS pode pedir a senha do Keychain depois de cada atualização.
- No Windows o app instala em Arquivos de Programas para todos os usuários; instalar e atualizar pede o administrador.
- A troca só funciona com o app numa pasta em que o usuário pode escrever; fora disso ele apenas avisa.
- A imagem do servidor é compilada no Mac e não roda nele com fidelidade (o emulador quebra o .NET): o primeiro teste em
  `amd64` de uma publicação é o próprio servidor. Se falhar, volte `VERSAO` para o `sha-` anterior.

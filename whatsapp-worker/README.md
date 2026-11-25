# Worker do WhatsApp

Roda o [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) e obedece à API do ClezarERP. Decisão e riscos no [ADR 0018](../docs/adr/0018-whatsapp-automatico.md): **use só números secundários**, a automação pode banir o número.

O worker não guarda nada de negócio. Os números e a fila ficam no banco da API; aqui só existe a sessão do WhatsApp de cada número (pasta `dados/sessoes`, que equivale a estar logado: não versione nem compartilhe).

## O que ele faz
- **Uma sessão por número**, cada uma com seu Chromium. O QR sai pela API (`/api/interno/whatsapp/eventos`) e chega ao desktop por SSE.
- **Uma fila por número, em série.** Antes de cada envio: "digitando" + espera aleatória de 1 a 5 s (`ESPERA_MINIMA_MS` / `ESPERA_MAXIMA_MS`). Só então envia.
- **Fotos:** mensagem com fotos sai em partes (o texto e depois cada foto), cada parte com o seu "digitando" e a sua espera. As fotos são baixadas antes de enviar qualquer coisa (só `https:` ou a própria API, sem redirecionamento, JPEG/PNG/WebP, até 10 MB); se uma não baixar, nada é enviado. Se o texto foi e uma foto falhou, o aviso é `parcial` e a API não repete a mensagem inteira.
- **Caixa de entrada** ([ADR 0019](../docs/adr/0019-caixa-de-entrada-do-whatsapp.md)): repassa à API cada mensagem que passa pelo número (recebida ou enviada; texto e foto, o resto só como aviso; grupos não). O conteúdo nunca vai para o log.
- Conta à API cada resultado (`enviada` / `falhou` / `parcial`) com nova tentativa se a API estiver fora do ar.
- Não reenvia mensagem repetida pela API (guarda os últimos 1000 ids enviados).
- Ao reiniciar, **reabre sozinho** as sessões salvas. Se a API não conhece mais o número, descarta a sessão.
- Ao desligar (`SIGINT`/`SIGTERM`/`SIGHUP`), fecha os navegadores e **mantém** as sessões salvas.

## Rodar
Node 22+. Na primeira vez, `npm install` não baixa o Chromium (o npm 11 bloqueia scripts de instalação): aprove o do `puppeteer` ou aponte um Chromium/Chrome já instalado.

```bash
cd whatsapp-worker
npm install
npm install-scripts approve puppeteer   # baixa o Chromium (ou use CHROMIUM_PATH)
```

```bash
WORKER_SEGREDO=<o mesmo da API> API_URL=http://localhost:8080 npm run dev
```

Em desenvolvimento, o F5 já sobe o worker (`scripts/worker-dev.sh`, com o mesmo segredo que o `launchSettings.json` dá à API). Em outros ambientes, o mesmo par liga o recurso na API:

```json
"Whatsapp": { "Worker": { "Url": "http://localhost:3110", "Segredo": "<o mesmo do worker>" } }
```

Sem `Url` e `Segredo` na API, o WhatsApp automático fica desligado (o gateway responde "não configurado").

## Produção (Docker)
O `infra/compose.yaml` já tem o serviço `whatsapp-worker`, **opcional**: só sobe com `--profile whatsapp`. Sem o perfil, a produção continua exatamente como antes (as variáveis `Whatsapp__Worker__*` da API ficam vazias e o recurso, desligado).

1. No `infra/.env` (que não vai para o git), acrescente (o segredo precisa ter 16+ letras e ser o mesmo nos dois lados; por exemplo `openssl rand -hex 32`):
```
WHATSAPP_WORKER_URL=http://whatsapp-worker:3110
WHATSAPP_WORKER_SEGREDO=<segredo longo>
# opcional: limite de memória do worker (padrão 1536m)
# WHATSAPP_WORKER_MEMORIA=2g
```
2. Suba tudo (o build baixa o Chromium do Debian e o `whatsapp-web.js` do GitHub; a imagem tem ~1,5 GB):
```bash
docker compose --env-file infra/.env --profile whatsapp -f infra/compose.yaml up -d --build
```
3. Conecte o número em Configurações da empresa → Números de WhatsApp (o QR aparece na tela, como em desenvolvimento).

Como ele roda: sem `ports` (só a API alcança o worker, pela rede interna); como usuário `node`, sem root, com `SEM_SANDBOX=1` (o Chromium não monta o sandbox dentro do contêiner; o isolamento é o do contêiner); `init: true` recolhe os processos que o Chromium deixa para trás; `mem_limit` reinicia sozinho um Chromium que vaza memória, sem derrubar o banco nem a API. As sessões ficam no volume `whatsapp_sessoes` e **voltam sozinhas** quando o contêiner reinicia (testado). Esse volume equivale a estar logado nas contas de WhatsApp: trate como segredo e não o copie para lugar nenhum. Logs: `docker compose --profile whatsapp -f infra/compose.yaml logs -f whatsapp-worker` (procure por `[sessao]`).

## Variáveis de ambiente
| Variável | Padrão | |
|---|---|---|
| `WORKER_SEGREDO` | (obrigatória, 16+ letras) | Segredo compartilhado com a API, nos dois sentidos |
| `API_URL` | (obrigatória) | Onde a API está |
| `PORT` / `HOST` | `3110` / `127.0.0.1` | Só a API deve alcançar o worker: não exponha a porta |
| `PASTA_DE_SESSOES` | `dados/sessoes` | Sessões salvas |
| `ESPERA_MINIMA_MS` / `ESPERA_MAXIMA_MS` | `1000` / `5000` | Espera antes de cada envio |
| `CHROMIUM_PATH` | (do Puppeteer) | Chromium/Chrome já instalado |
| `SEM_SANDBOX` | desligado | `1` em Docker como root (o Chromium não abre com sandbox) |

## Testes
```bash
npm test          # fila, gerenciador, servidor HTTP, relator e config; sem WhatsApp real
npm run typecheck
```
Os testes usam sessões de mentira. A integração com o WhatsApp de verdade (QR, envio) só se confirma à mão, com um número secundário.

## Versão do whatsapp-web.js (fixada num commit)
O worker usa o `whatsapp-web.js` **de um commit fixo da `main`** (`package.json`), e não da versão publicada no npm. Motivo: em 24/11/2026 o WhatsApp Web mudou por dentro, a 1.34.8 (de 12/11) parou de gerar o QR (`Waiting failed: 30000ms exceeded`), e a correção (`fix: Socket`, #201990) entrou na `main` no mesmo dia, antes de virar uma versão publicada. Quando sair uma versão nova no npm que inclua essa correção, volte para `"whatsapp-web.js": "^<versão>"`. Para trocar de commit, atualize o hash no `package.json` e teste (QR e envio) antes de commitar. O `npm ci` precisa de `git` e de acesso ao GitHub.

## Se o QR não aparece
O `initialize()` do whatsapp-web.js espera 30 s a página do WhatsApp Web ficar pronta; sem isso a sessão cai e o terminal do worker mostra `O número ... desconectou: Waiting failed: 30000ms exceeded`. Há duas causas conhecidas: a versão antiga do WhatsApp Web que a biblioteca fixa por padrão (o worker já a desliga com `webVersionCache: none`) e uma mudança do WhatsApp que deixa a biblioteca desatualizada (veja a seção acima). Nesse caso, veja os commits recentes da `main` do projeto ([wwebjs/whatsapp-web.js](https://github.com/wwebjs/whatsapp-web.js)), fixe um que funcione e teste antes.

## Memória
Cada número é um Chromium inteiro. Meça com 1 e com 3 números conectados antes de dimensionar o servidor.

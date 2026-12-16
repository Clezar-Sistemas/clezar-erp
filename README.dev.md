# ClezarERP: guia de desenvolvimento

Documentação técnica do projeto. Para a visão do produto, veja o [README.md](README.md).

ERP multiempresa para confecção de pijamas. Backend ASP.NET Core 10 + PostgreSQL no mini PC; cliente desktop em Electron (Windows e macOS).

```
backend/   solução .NET (Api, Application, Domain, Infra, Tests)
desktop/   app Electron + React
docs/      domain brief e decisões
```

Como as pastas são organizadas (por assunto: Pessoas, Identidade, Comum...) e onde cada coisa vai: [docs/adr/0006-organizacao-de-pastas.md](docs/adr/0006-organizacao-de-pastas.md).

Contexto funcional: [docs/domain-brief.md](docs/domain-brief.md).

## Rodar o backend

Pré-requisito: .NET 10 SDK.

```bash
cd backend
dotnet build
dotnet test
dotnet run --project src/ClezarERP.Api
```

Health check: `GET /health`.

## Desenvolvimento local (F5 no VS Code)

Pré-requisitos: .NET 10 SDK, Node 22+, Docker (só para o Postgres) e as extensões recomendadas do projeto (C# Dev Kit). O VS Code oferece instalá-las ao abrir a pasta.

1. Abra a pasta na raiz do repositório (se o Docker estiver fechado, a task `banco-local` abre o Docker Desktop e espera ele ficar pronto).
2. Em **Executar e Depurar** (⇧⌘D), escolha **Tudo: API (hot reload) + Desktop** e aperte **F5**.

Só isso. O F5 executa, nesta ordem:
0. `liberar-api`: encerra API e `dotnet watch` antigos desta pasta que ficaram segurando a porta 8080 (parar a depuração do hot reload pode deixá-los órfãos). Ao parar, o mesmo script roda de novo. Para rodar na mão: `scripts/liberar-api.sh` (com `--simular` mostra o que encerraria). Não toca em programas de outras pastas.
1. `banco-local`: `docker compose -f infra/compose.dev.yaml up -d --wait`, só o Postgres (porta 5434), com o mesmo init de papéis da produção: dono do schema `clezar_owner` e API conectando como `clezar_app` (sem superusuário, então o isolamento entre empresas funciona).
2. `build-api`: compila a API (os erros aparecem no painel Problemas).
3. `scripts/api-dev.sh` (a API com hot reload), junto com o app Electron (com `npm install` antes, se faltar) **ao mesmo tempo**; o script também aplica as migrations (a conexão do dono, `--migrar`) e carrega os dados de exemplo (`scripts/carregar-exemplo.sh`) enquanto a API sobe. É idempotente: só carrega se o banco ainda não tem nenhuma empresa. O app não espera a API. Enquanto ela compila e sobe, ele mostra "Conectando ao servidor..." e, quando ela responde, segue para o login (ou retoma a sessão guardada).

Os dados de exemplo **não são código nem seeder**: são um dump SQL versionado, `infra/db/exemplo.sql`, com **4 empresas, 8 usuários** e movimento de todos os módulos (cadastros, produtos com selos e fotos, estoque, compras, vendas, devoluções, encomendas, fichas de revendedor, contas a pagar e receber com baixas, recorrentes, extrato). O dump é gerado **pela própria API** (`scripts/gerar-exemplo.sh`), então respeita as regras de negócio. O que o sistema cria sozinho em qualquer ambiente (inclusive produção) é só o administrador inicial, por `Bootstrap__Login` e `Bootstrap__Senha`, e os meios de pagamento comuns que a tela oferece.

O app já abre apontando para a API local: o `launch.json` define `CLEZAR_SERVIDOR=http://localhost:8080` para o Electron. A senha de todos os usuários de exemplo é `demo1234`. Logins:

| Login | Empresas |
|---|---|
| `admin` | Administrador da plataforma: abre só a **Administração** (empresas e usuários) e não entra em nenhuma empresa (ADR 0011). |
| `usuario1` | Sono Leve Pijamas e Lua Nova Confecções |
| `usuario2` | Sono Leve Pijamas (a empresa com mais dados) |
| `usuario3` | Sono Leve Pijamas e Aconchego Baby |
| `usuario4` | Lua Nova Confecções |
| `usuario5` | Aconchego Baby |
| `usuario6` | Noite Estrelada Moda Íntima (a menor) |
| `usuario7` | as quatro empresas |

As fotos dos produtos de exemplo são endereços diretos do picsum.photos (precisa de internet para aparecerem). Para homologação, `scripts/carregar-exemplo.sh <url-do-dono>` carrega o mesmo arquivo num banco já migrado e vazio.

**Configurações de execução** (`.vscode/launch.json`):

| Configuração | Para quê |
|---|---|
| **API (hot reload)** | `dotnet watch`: salvou um `.cs`, a API se atualiza sozinha. |
| **API (debugger)** | Debugger do .NET com breakpoints (sem hot reload). |
| **Desktop (Electron, hot reload)** | O app com recarga automática; breakpoints no processo principal. O DevTools (⌥⌘I) e o menu "Padrões (exemplo)" só existem em desenvolvimento. Para ver o aviso de nova versão: `CLEZAR_ATUALIZACAO=manual npm run dev` (ou `baixando`, `pronta`). |
| **Worker do WhatsApp** | O worker do WhatsApp automático (porta 3110). |
| **Tudo: API (hot reload) + Desktop** | API, app e worker juntos, com hot reload. |
| **Tudo: API (debugger) + Desktop** | API, app e worker juntos, com debugger na API. |

**Bom saber**
- Mudou o modelo do banco? Gere a migration; ela é aplicada no próximo F5 (`scripts/api-dev.sh`).
- Os dados que a plataforma gera (lista de bancos consultada pelo job, chaves que cifram os segredos das integrações) ficam numa pasta da sua máquina (`~/Library/Application Support/ClezarERP/dados` no macOS; mude com `Dados:Pasta`). Entre como `admin` > Administração > Jobs para atualizar a lista de bancos; sem isso vale a lista embutida.
- Quer mais ou outros dados de exemplo? Ajuste `scripts/exemplo/gerar.py` (quantidades, nomes, fluxos) e rode `scripts/gerar-exemplo.sh` (leva alguns minutos; usa um banco à parte e regrava `infra/db/exemplo.sql`). Quer o banco de dev com o exemplo atualizado? Recomece-o: `docker compose -f infra/compose.dev.yaml down -v` e dê F5. Montou dados bons no próprio app e quer guardá-los? `scripts/exportar-exemplo.sh` grava o banco de dev no arquivo.
- As fotos de produto ficam, em desenvolvimento, numa pasta da sua máquina (`~/Library/Application Support/ClezarERP/imagens` no macOS; mude com `Armazenamento:PastaLocal`), servida pela própria API: nada vai para a nuvem. Para ligar o Cloudflare R2 (produção), defina `Armazenamento__Provedor=R2` e `Armazenamento__R2__ServiceUrl`, `__UrlPublica`, `__Bucket`, `__AccessKeyId` e `__SecretAccessKey` por variável de ambiente ou segredo, nunca no repositório (ADR 0008).
- As configurações só de desenvolvimento (conexão do banco, chave JWT de dev, limite de login) ficam em `appsettings.Development.json`, que só vale com `ASPNETCORE_ENVIRONMENT=Development`. As senhas do compose de desenvolvimento valem só para a sua máquina.
- Cada tela de listagem aparece com **duas requisições** no log da API em desenvolvimento. É esperado: o `<StrictMode>` do React (`desktop/src/renderer/src/app/main.tsx`) monta, desmonta e monta de novo cada componente em dev, e o efeito de carga da grid (`DataGrid.tsx`) dispara a requisição nas duas montagens. O cliente aborta a primeira e só a segunda alimenta a tela, mas o servidor já tinha recebido e responde 200 às duas. No build de produção do Electron sai uma só. Não remova o StrictMode por causa disso; ele serve para pegar bugs de efeito.
- Tinha o container antigo `clezar-dev-db` (porta 5433, de versões anteriores deste passo a passo)? Pode remover: `docker rm -f clezar-dev-db && docker volume rm clezar-dev-pgdata`.

## WhatsApp automático
O worker mora em [outro repositório](https://github.com/CharlesClezar/whatsapp-worker) ([ADR 0031](docs/adr/0031-worker-do-whatsapp-central.md)). Ele é um serviço central, com a versão 2.0.0 ou mais nova. Clone uma vez ao lado deste:

```bash
gh repo clone CharlesClezar/whatsapp-worker ../whatsapp-worker
```

O F5 sobe também o worker: as duas opções **Tudo** incluem a configuração **Worker do WhatsApp**, que roda `scripts/worker-dev.sh` (na primeira vez ele instala as dependências). Para rodar sem o VS Code:

```bash
scripts/worker-dev.sh
```

O script usa o Chrome, Brave ou Chromium instalado (ou o caminho em `CHROMIUM_PATH`). Use **só um número secundário**: as sessões salvas em `../whatsapp-worker/dados/` são reabertas a cada F5. O ERP já vem cadastrado, e o painel de consumo fica em <http://localhost:3110> (chave `admin-de-desenvolvimento`). Sessões da 1.x não valem: desconecte o número e conecte de novo.

## Fluxo de trabalho

Toda mudança entra por branch + PR com CI verde. A proteção de branch do GitHub não está disponível no plano Free para repositório privado, então um hook local bloqueia push direto na `main`. Ative uma vez por clone:

```bash
sh scripts/setup-hooks.sh
```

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
3. `scripts/api-dev.sh` (a API com hot reload), junto com o app Electron (com `npm install` antes, se faltar) **ao mesmo tempo**; o script também aplica as migrations e semeia os dados de exemplo (a conexão do dono, `--migrar --semear`) enquanto a API sobe. É idempotente: o que já existe não é duplicado, e empresa que já tem clientes não recebe mais. O app não espera a API. Enquanto ela compila e sobe, ele mostra "Conectando ao servidor..." e, quando ela responde, segue para o login (ou retoma a sessão guardada).

Os dados de exemplo **não estão no código**: ficam na seção `Semente` de `backend/src/ClezarERP.Api/appsettings.Development.json` (empresas, usuários com login, senha e empresas, e quantos clientes gerar por empresa). Os clientes são gerados com Bogus (nomes, telefones e cidades brasileiros, CPFs válidos, sempre os mesmos). O `--semear` só roda em `Development`.

O app já abre apontando para a API local: o `launch.json` define `CLEZAR_SERVIDOR=http://localhost:8080` para o Electron. Entre com `usuario1` / `demo1234` (as duas empresas: a **Empresa Dev A** tem 25 clientes e a **Empresa Dev B** começa vazia, útil para conferir o isolamento), `usuario2` (só Empresa Dev A) ou `usuario3` (só Empresa Dev B), todos com a mesma senha. `admin` / `admin` é o administrador da plataforma: abre só a **Administração** (empresas e usuários) e não entra em nenhuma empresa (ADR 0011). Usuário que já existe no banco não é alterado pelo seed: para trocar os usuários antigos, recomece o banco (abaixo).

**Configurações de execução** (`.vscode/launch.json`):

| Configuração | Para quê |
|---|---|
| **API (hot reload)** | `dotnet watch`: salvou um `.cs`, a API se atualiza sozinha. |
| **API (debugger)** | Debugger do .NET com breakpoints (sem hot reload). |
| **Desktop (Electron, hot reload)** | O app com recarga automática; breakpoints no processo principal. O DevTools (⌥⌘I) e o menu "Padrões (exemplo)" só existem em desenvolvimento. |
| **Worker do WhatsApp** | O worker do WhatsApp automático (porta 3110), com breakpoints. |
| **Tudo: API (hot reload) + Desktop** | API, app e worker juntos, com hot reload. |
| **Tudo: API (debugger) + Desktop** | API, app e worker juntos, com debugger na API. |

**Bom saber**
- Mudou o modelo do banco? Gere a migration; ela é aplicada no próximo F5 (`scripts/api-dev.sh`).
- Os dados que a plataforma gera (lista de bancos consultada pelo job, chaves que cifram os segredos das integrações) ficam numa pasta da sua máquina (`~/Library/Application Support/ClezarERP/dados` no macOS; mude com `Dados:Pasta`). Entre como `admin` > Administração > Jobs para atualizar a lista de bancos; sem isso vale a lista embutida.
- Quer outros usuários ou mais clientes de exemplo? Edite `Semente` em `appsettings.Development.json`. Usuário que já existe não é alterado: para recomeçar do zero, `docker compose -f infra/compose.dev.yaml down -v`.
- As fotos de produto ficam, em desenvolvimento, numa pasta da sua máquina (`~/Library/Application Support/ClezarERP/imagens` no macOS; mude com `Armazenamento:PastaLocal`), servida pela própria API: nada vai para a nuvem. Para ligar o Cloudflare R2 (produção), defina `Armazenamento__Provedor=R2` e `Armazenamento__R2__ServiceUrl`, `__UrlPublica`, `__Bucket`, `__AccessKeyId` e `__SecretAccessKey` por variável de ambiente ou segredo, nunca no repositório (ADR 0008).
- As configurações só de desenvolvimento (conexão do banco, chave JWT de dev, limite de login) ficam em `appsettings.Development.json`, que só vale com `ASPNETCORE_ENVIRONMENT=Development`. As senhas do compose de desenvolvimento valem só para a sua máquina.
- Cada tela de listagem aparece com **duas requisições** no log da API em desenvolvimento. É esperado: o `<StrictMode>` do React (`desktop/src/renderer/src/app/main.tsx`) monta, desmonta e monta de novo cada componente em dev, e o efeito de carga da grid (`DataGrid.tsx`) dispara a requisição nas duas montagens. O cliente aborta a primeira e só a segunda alimenta a tela, mas o servidor já tinha recebido e responde 200 às duas. No build de produção do Electron sai uma só. Não remova o StrictMode por causa disso; ele serve para pegar bugs de efeito.
- Tinha o container antigo `clezar-dev-db` (porta 5433, de versões anteriores deste passo a passo)? Pode remover: `docker rm -f clezar-dev-db && docker volume rm clezar-dev-pgdata`.

## WhatsApp automático
O F5 sobe também o worker Node ([whatsapp-worker/README.md](whatsapp-worker/README.md)): as duas opções **Tudo** incluem a configuração **Worker do WhatsApp**, que roda `scripts/worker-dev.sh` (na primeira vez ele instala as dependências). Para rodar sem o VS Code:

```bash
scripts/worker-dev.sh
```

O script usa o Chrome, Brave ou Chromium instalado (ou o caminho em `CHROMIUM_PATH`). Use **só um número secundário**: as sessões salvas em `whatsapp-worker/dados/` são reabertas a cada F5.

## Fluxo de trabalho

Toda mudança entra por branch + PR com CI verde. A proteção de branch do GitHub não está disponível no plano Free para repositório privado, então um hook local bloqueia push direto na `main`. Ative uma vez por clone:

```bash
sh scripts/setup-hooks.sh
```

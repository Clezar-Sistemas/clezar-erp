# ClezarERP

ERP multiempresa para confecção de pijamas. Backend ASP.NET Core 10 + PostgreSQL no mini PC; cliente desktop em Electron (Windows e macOS).

```
backend/   solução .NET (Api, Application, Domain, Infra, Tests)
desktop/   app Electron + React (em breve)
docs/      domain brief e decisões
```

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

1. Abra a pasta na raiz do repositório e deixe o Docker rodando.
2. Em **Executar e Depurar** (⇧⌘D), escolha **Tudo: API (hot reload) + Desktop** e aperte **F5**.

Só isso. A primeira execução:
- sobe um container Postgres só para o banco (porta 5433, para não colidir com outro na 5432) e o reaproveita nas próximas;
- faz a API se preparar sozinha em desenvolvimento: cria o banco, o papel `clezar_app` (sem superusuário, como em produção, então o isolamento entre empresas funciona), aplica as migrations e, se o banco estiver vazio, cria dados de exemplo;
- instala as dependências do app (`npm install`), se ainda não foram instaladas, e abre o Electron.

No app, informe o servidor `http://localhost:8080` (só na primeira vez) e entre com `ana.dev` / `Dev-Senha-5678`. Ela tem duas empresas: a **Empresa Dev A** tem 25 clientes de exemplo e a **Empresa Dev B** começa vazia, útil para conferir o isolamento. Também existem `bia.dev` (só Empresa Dev B, mesma senha) e `admin` / `Dev-Root-5678` (administrador global, nas duas empresas).

**Configurações de execução** (`.vscode/launch.json`):

| Configuração | Para quê |
|---|---|
| **API (hot reload)** | `dotnet watch`: salvou um `.cs`, a API se atualiza sozinha. |
| **API (debugger)** | Debugger do .NET com breakpoints (sem hot reload). |
| **Desktop (Electron, hot reload)** | O app com recarga automática; breakpoints no processo principal. O DevTools (⌥⌘I) e o menu "Padrões (exemplo)" só existem em desenvolvimento. |
| **Tudo: API (hot reload) + Desktop** | As duas juntas, com hot reload. |
| **Tudo: API (debugger) + Desktop** | As duas juntas, com debugger na API. |

**Bom saber**
- Mudou o modelo do banco? Gere a migration; ela é aplicada na próxima vez que a API subir.
- Para recomeçar do zero: `docker rm -f clezar-dev-db && docker volume rm clezar-dev-pgdata`.
- Os valores locais (conexões, chave JWT de desenvolvimento) ficam em `backend/src/ClezarERP.Api/Properties/launchSettings.json`. São só para a sua máquina e nunca valem em produção (o preparo local só roda com `ASPNETCORE_ENVIRONMENT=Development`).
- Já tem Postgres na máquina? Troque as conexões em `launchSettings.json` e o container não é necessário (a tarefa `banco-local` pode ser removida das configurações).

## Fluxo de trabalho

Toda mudança entra por branch + PR com CI verde. A proteção de branch do GitHub não está disponível no plano Free para repositório privado, então um hook local bloqueia push direto na `main`. Ative uma vez por clone:

```bash
sh scripts/setup-hooks.sh
```

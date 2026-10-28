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

## Desenvolvimento local (com recarga automática, sem Docker Compose)

Backend e app rodam direto na sua máquina; só o banco precisa de um Postgres. Pré-requisitos: .NET 10 SDK, Node 22+ e Docker (apenas para o container do banco; veja a alternativa abaixo).

```bash
scripts/dev/db.sh                 # 1x: Postgres numa porta própria (5433), roles e migrations
scripts/dev/api.sh                # terminal 1: API em http://localhost:8080 com dotnet watch (hot reload)
node scripts/dev/seed.mjs         # 1x, com a API no ar: empresas, usuários e clientes de exemplo
cd desktop && npm install && npm run dev   # terminal 2: app Electron com hot reload
```

No app, informe o servidor `http://localhost:8080` e entre com `ana.dev` / `Dev-Senha-5678` (duas empresas). O `seed.mjs` imprime todos os usuários. Ele pode rodar de novo: só cria o que falta.

- **Backend:** salvou um `.cs`, a API se atualiza sozinha. Mudou o modelo do banco? Gere a migration e rode `scripts/dev/db.sh` de novo.
- **App:** mudanças em `desktop/src` aparecem na janela sem reabrir. O DevTools (⌥⌘I) e o menu "Padrões (exemplo)" só existem em desenvolvimento.
- **Isolamento:** a API conecta com o papel `clezar_app` (sem superusuário), como em produção, então o RLS funciona também aqui. Para conferir, use a Empresa Dev B, que começa vazia.
- **Já tem Postgres instalado?** `DEV_DB_MODE=local PGUSER=... scripts/dev/db.sh` usa o seu, sem Docker.
- **Recomeçar do zero:** `docker rm -f clezar-dev-db && docker volume rm clezar-dev-pgdata && rm -rf .dev`.
- Segredos e conexões locais ficam em `.dev/` (ignorada pelo Git).

## Fluxo de trabalho

Toda mudança entra por branch + PR com CI verde. A proteção de branch do GitHub não está disponível no plano Free para repositório privado, então um hook local bloqueia push direto na `main`. Ative uma vez por clone:

```bash
sh scripts/setup-hooks.sh
```

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

ERP multiempresa para confecção de pijamas. Backend ASP.NET Core 10 + PostgreSQL; cliente desktop Electron + React (Windows/macOS). Documentação e commits em português. Contexto funcional em `docs/domain-brief.md`; decisões em `docs/adr/` (leia o ADR relevante antes de mexer na área).

## Comandos

Backend (.NET 10 SDK, a partir de `backend/`):
```bash
dotnet build
dotnet test                                   # usa Testcontainers: precisa do Docker rodando
dotnet test --filter "FullyQualifiedName~NomeDoTeste"   # um teste
dotnet run --project src/ClezarERP.Api        # health: GET /health
dotnet run --project src/ClezarERP.Api -- --migrar   # só aplica migrations (use o dono do schema na conexão)
dotnet tool restore && dotnet ef ...          # dotnet-ef fixado em dotnet-tools.json
```
`TreatWarningsAsErrors` está ligado: warning quebra o build.

Desktop (Node 22+, a partir de `desktop/`):
```bash
npm run dev            # electron-vite
npm test               # vitest run (um arquivo: npx vitest run caminho/arquivo.test.tsx)
npm run typecheck      # 3 tsconfigs: node, web, tests
npm run gerar:api      # regenera src/comum/api/schema.d.ts a partir de docs/openapi/openapi.json
```

iOS (Xcode, a partir de `ios/`; ver `ios/README.md` e ADR 0032):
```bash
cd Nucleo && DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer swift test
```

Ambiente completo: F5 no VS Code com **Tudo: API (hot reload) + Desktop** (sobe Postgres de dev via `infra/compose.dev.yaml`, migra, semeia). Logins de dev e detalhes no README.dev.md. Recomeçar o banco de dev: `docker compose -f infra/compose.dev.yaml down -v`.

Uma vez por clone: `sh scripts/setup-hooks.sh` — hook que bloqueia push na `main`. Tudo entra por branch + PR com CI verde.

**Fluxo.** Trabalho novo sai da `develop` e volta por PR para ela (CI leve: só a parte que mudou; nada é publicado). Fechar versão é uma PR `develop` → `main`, subindo `version` no `desktop/package.json` se o app mudou (`0.2.0`, `0.3.0`); o merge publica servidor e app. Correção urgente: branch a partir da `main`, PR para a `main` (`0.2.1`) e, depois, PR da `main` para a `develop`.

## Arquitetura

**Contrato OpenAPI é fonte de verdade entre as pontas.** `docs/openapi/openapi.json` é versionado e verificado por `ContratoOpenApiTests`. Mudou endpoint/DTO: rode `ATUALIZAR_CONTRATO=1 dotnet test --filter Contrato_versionado`, depois `npm run gerar:api` no desktop e commite os dois (o job `desktop` do CI falha se `schema.d.ts` divergir).

**Multiempresa em duas camadas (ADR 0002).** Toda tabela de negócio tem `empresa_id` (herda `EntidadeTenant`):
1. EF Core: filtro global + validação no `SaveChanges`.
2. Postgres: Row Level Security forçado; a API conecta como `clezar_app` (sem BYPASSRLS) e o interceptor de conexão (`Infra/Tenancy`) define `app.empresa_id`. Migrations rodam como dono (`clezar_owner`).
Toda tabela nova com `empresa_id` precisa chamar `RowLevelSecurity.Aplicar` na migration; um teste falha se faltar. A empresa vem sempre da sessão autenticada, nunca do corpo da requisição. Auth: JWT (ADR 0003). Fiscal fica atrás de interface (ADR 0005).

**Organização por assunto, não por tipo técnico (ADR 0006).** Backend: Domain / Application / Infra / Api, cada um agrupado por assunto (`Pessoas`, `Identidade`, `Comum`); entidades em `Domain/Entities/<assunto>`, services da Infra em `Infra/Services/<assunto>`, namespace sempre igual à pasta. `Infra/Data` (DbContext, Configurations, Migrations) fica junto; `Api/Controllers` vai por módulo, com rota `/api/<módulo>/<recurso>` (ADR 0030) e o resto da Api vai em `Api/Infraestrutura/*`. Testes espelham essa estrutura. Módulo novo = uma pasta em `Domain/Entities`, `Application` e `Infra/Services`.

Desktop (`desktop/src`): `main/` + `preload/` (Electron), `comum/` (tipos e cliente da API gerado, alias `@comum`), `renderer/src/{app,features,shared}`. Regras de import: `shared` só importa de `shared`; `features` importa de `shared` e `app`, sem importar de outra feature; `app` importa de tudo. Imports sempre via `@/`, nunca `../../..`. Design system em `docs/design-system.md`; release do desktop em `docs/desktop-release.md`.

## Convenções

- Dados de exemplo/homologação não são seeder: ficam em `infra/db/exemplo.sql` (dump versionado, carregado por `scripts/carregar-exemplo.sh`, gerado pela API com `scripts/gerar-exemplo.sh`). O que vale em todo ambiente é só o `Bootstrap__*` (admin inicial). Mudou migration e o teste `DadosDeExemploTests` quebrou? Regenere o exemplo.
- Configs só de desenvolvimento (conexão, chave JWT de dev) ficam em `appsettings.Development.json`.
- Migrations têm `.editorconfig` próprio; PRs seguem `.github/PULL_REQUEST_TEMPLATE.md`.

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

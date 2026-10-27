# 0001 — Stack

**Status:** aceita

## Contexto
ERP para duas empresas de confecção, 2–3 usuários cada, servidor em mini PC próprio, clientes em Windows e macOS e, no futuro, iPhone em Swift.

## Decisão
- Backend: ASP.NET Core 10 com Controllers, EF Core e PostgreSQL 16, em Docker no mini PC.
- Desktop: Electron + React + TypeScript.
- Contrato: REST com OpenAPI; clientes TypeScript e Swift gerados a partir dele.
- Acesso remoto: Tailscale, sem portas abertas na internet.

## Consequências
O contrato OpenAPI é a ponte entre back e clientes. Sem modo offline na primeira versão: o app depende de a API estar acessível.

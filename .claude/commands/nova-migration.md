---
description: Cria uma migration do EF Core seguindo as regras de multiempresa (RLS)
argument-hint: <NomeDaMigration>
---

Crie a migration `$ARGUMENTS` em `backend/`:

1. `dotnet tool restore`, depois `dotnet ef migrations add $ARGUMENTS --project src/ClezarERP.Infra --startup-project src/ClezarERP.Api`.
2. Se a migration cria tabela com `empresa_id` (herda `EntidadeTenant`), confirme que o `Up` chama `RowLevelSecurity.Aplicar` (ou `AplicarEmpresaOpcional` quando a empresa é opcional, como em `audit_logs`) e, se não chamar, adicione. Veja `src/ClezarERP.Infra/Tenancy/RowLevelSecurity.cs` e o ADR `docs/adr/0002-multiempresa-rls.md`.
3. Rode `dotnet test` (há um teste que falha se tabela com `empresa_id` estiver sem RLS forçado).
4. Se mudou algo exposto pela API, atualize o contrato OpenAPI (veja o CLAUDE.md).

Não escreva migration de dados: o app ainda não está em produção.

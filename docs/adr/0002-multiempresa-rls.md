# 0002 — Multiempresa com isolamento em duas camadas

**Status:** aceita

## Contexto
Cada empresa é um tenant totalmente independente. Vazamento entre empresas é o pior defeito possível.

## Decisão
Banco único; toda tabela de negócio tem `empresa_id` e herda `EntidadeTenant`.
1. **Aplicação:** filtro global do EF Core e validação no `SaveChanges` (nunca grava em outra empresa).
2. **Banco:** Row Level Security forçado. A aplicação conecta com o papel `clezar_app` (sem `BYPASSRLS`) e a empresa vai na variável de sessão `app.empresa_id`, definida por interceptor. Sem variável, nenhuma linha é visível.
3. Um teste falha se existir tabela com `empresa_id` sem RLS forçado.

A empresa sempre vem da sessão autenticada, nunca do corpo da requisição.

## Consequências
Migrations rodam com outro papel (dono das tabelas). Toda tabela nova com `empresa_id` precisa chamar `RowLevelSecurity.Aplicar` na migration.

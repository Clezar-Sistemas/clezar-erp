# 0006 — Organização de pastas: por assunto, não por tipo técnico

**Status:** aceita

## Decisão
Nos dois lados, o código é agrupado pelo **assunto do negócio** (Pessoas, Identidade...) e só depois pelo papel técnico. O que não é de assunto nenhum fica em `Comum` (backend) ou `shared` (desktop).

### Desktop (`desktop/src`)
```
main/ preload/        processo principal do Electron e a ponte (preload)
comum/                tipos e contrato da API usados por main, preload e renderer (alias @comum)
renderer/src/
├── app/              a casca: App, Layout, abas, navegação, módulos, busca global, TelaDeListagem
├── features/         um assunto por pasta
│   ├── pessoas/      cadastro único de cliente, revendedor e fornecedor (subpastas clientes/, ...)
│   └── hub/          tela do módulo, login e a tela-modelo de padrões
├── shared/           reutilizável, sem regra de negócio
│   ├── ui/           botão, cartão, diálogo, toasts, ícones, mascote...
│   ├── form/  grid/  inputs/  lib/
├── styles/           global.css (tokens de tema), mascote.css
└── assets/
```
Regras de dependência (o que cada pasta pode importar):
- `shared` importa só de `shared`;
- `features` importa de `shared` e de `app` (navegação); uma feature não importa de outra, salvo por necessidade clara (hoje a tela-modelo usa o seletor de cliente);
- `app` importa de tudo.

Imports sempre pelo alias `@/` (a partir de `renderer/src`), nunca `../../..`.

### Backend (`backend/src`)
Os quatro projetos continuam (Domain, Application, Infra, Api), cada um com as mesmas pastas de assunto:
```
Pessoas/      Cliente, Fornecedor, Revendedor (+ contratos, services)
Identidade/   Usuario, Empresa, UsuarioEmpresa, RefreshToken, Auth, Administracao
Comum/        base das entidades, auditoria, idempotência, abstrações, listagem, tenancy
Numeracao/    sequência de numeração por empresa
```
Exceções, de propósito:
- `Infra/Data` (DbContext, Configurations, Migrations) fica junto: é o EF Core inteiro num lugar só.
- `Api/Controllers` fica plano (convenção do ASP.NET); o que não é controller vai em `Api/Infraestrutura/*` (erros, segurança, validação, observabilidade, idempotência, tenancy HTTP, semeador de desenvolvimento).
- Testes espelham a estrutura (`Pessoas/`, `Identidade/`, `Comum/`, `Plataforma/`); `Infra/` guarda só os helpers de teste.

Namespace = pasta (`ClezarERP.Domain.Pessoas`). Módulo novo (ex.: Produtos) ganha uma pasta com o mesmo nome em cada projeto.

## Consequências
Mexer em um assunto toca poucas pastas. Em troca, uma entidade usada por vários assuntos precisa de `using` de mais de um namespace, e o que serve a todos tem de ser decidido (`Comum`/`shared`) em vez de largado onde calhar.

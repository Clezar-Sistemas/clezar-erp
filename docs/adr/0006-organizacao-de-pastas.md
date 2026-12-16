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
Os quatro projetos continuam (Domain, Application, Infra, Api). Na **Infra, os services ficam dentro de `Services/`**, separados por assunto:
```
Infra/
├── Services/
│   ├── Pessoas/       ClienteService, FornecedorService, RevendedorService
│   ├── Identidade/    AuthService, AdministracaoService
│   └── Comum/         NumeracaoService
├── Listagem/          ferramentas de listagem (consulta, mapa, extensões)
├── Tenancy/           RLS e interceptor de conexão
└── Data/              DbContext, Configurations, Migrations
```
No **Domain**, as entidades ficam em `Entities/`, separadas por assunto; o que não é entidade fica ao lado:
```
Domain/
├── Entities/
│   ├── Pessoas/       Cliente, Fornecedor, Revendedor
│   ├── Identidade/    Usuario, Empresa, UsuarioEmpresa, RefreshToken
│   └── Comum/         EntidadeBase, AuditLog, IdempotencyRecord, SequenciaNumeracao
├── Numeracao/         Referencia, TipoDeNumeracao
├── Documentos/        validação de CPF/CNPJ
└── Excecoes/
```
No Application, o agrupamento é por assunto (`Pessoas/`, `Identidade/`, `Comum/`). O namespace é sempre igual à pasta (`ClezarERP.Domain.Entities.Pessoas`).

Exceções, de propósito:
- `Infra/Data` fica junto: é o EF Core inteiro num lugar só.
- `Api/Controllers` fica plano enquanto a migração do [ADR 0030](0030-api-organizada-por-modulo.md) não termina (depois, uma pasta por módulo); o que não é controller vai em `Api/Infraestrutura/*` (erros, segurança, validação, observabilidade, idempotência, tenancy HTTP, semeador de desenvolvimento).
- Testes espelham a estrutura (`Pessoas/`, `Identidade/`, `Comum/`, `Plataforma/`); `Infra/` guarda só os helpers de teste.

Módulo novo (ex.: Produtos): uma pasta `Produtos` em `Domain/Entities`, `Application` e `Infra/Services`.

## Consequências
Mexer em um assunto toca poucas pastas. Em troca, uma entidade usada por vários assuntos precisa de `using` de mais de um namespace, e o que serve a todos tem de ser decidido (`Comum`/`shared`) em vez de largado onde calhar.

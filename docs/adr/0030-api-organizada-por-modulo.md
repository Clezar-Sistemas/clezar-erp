# ADR 0030: API organizada por módulo

**Status:** aceita (migração em andamento: Estoque e Compras feitos)

## Contexto
A tela é dividida em módulos (Vendas, Estoque, Compras...), mas a API não era: os controllers ficavam numa pasta só e as
rotas eram soltas (`/api/colecoes`, `/api/marcas`, `/api/grades`, só produtos estava em `/api/produtos`). Para mexer num
módulo era preciso procurar arquivos espalhados. Complementa o [ADR 0006](0006-organizacao-de-pastas.md): Domain,
Application e Infra já são por assunto; faltava a Api.

## Decisão
- A rota é `/api/<módulo>/<recurso>` (`/api/estoque/produtos`, `/api/estoque/colecoes`).
- O controller fica em `Api/Controllers/<Módulo>/`, com o namespace igual à pasta (`ClezarERP.Api.Controllers.Estoque`).
- Os controllers-base abstratos (`CadastrosComNomeController`...) ficam em `Api/Controllers`.
- Quando mais de um módulo usa o mesmo cadastro (cliente em Vendas e em Encomendas), o controller é um só e ganha **uma
  rota por módulo** (`[Route("api/vendas/clientes")]` e `[Route("api/encomendas/clientes")]`). O conceito interno de
  Pessoas continua no Domain, no Application e na Infra; a API só fala nos termos do usuário (cliente, revendedor...).
- Ficam fora de módulo: `auth`, `conta`, `versao` e `whatsapp` (usados com caminho fixo pelo Electron e pelo worker).
- Um teste (`RotasPorModuloTests`) falha se um controller numa pasta de módulo não tiver ao menos uma rota `api/<módulo>/` ou tiver rota que não comece com o nome de um módulo.

## Migração
Um PR por módulo, na ordem: Estoque, Compras, Vendas, Encomendas, Fichas, Financeiro, Plataforma e Impressão. Cada PR move
os controllers, troca as rotas, regenera o contrato OpenAPI e o `schema.d.ts` e atualiza os testes. Enquanto não migrados,
os controllers continuam soltos em `Api/Controllers` e o teste não os cobra. O app ainda não está em produção, então não há
cliente antigo para manter.

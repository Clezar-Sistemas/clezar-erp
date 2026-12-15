# ADR 0030: API organizada por módulo

**Status:** aceita (migração concluída)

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

## Mapa
Módulos: `estoque`, `compras`, `vendas`, `encomendas`, `fichas`, `financeiro`, `administracao`, `impressao`. A Administração
tem `/api/administracao` (empresas e usuários da plataforma, só administrador), `integracoes`, `jobs`, `auditoria` e
`minha-empresa`. Cadastros usados por outros módulos (cliente, meio de pagamento, conta bancária...) têm uma rota por módulo
que de fato os chama (`/api/vendas/clientes`, `/api/encomendas/clientes`, `/api/financeiro/clientes`); o desktop usa a rota do
próprio módulo. Rota nova de outro módulo só entra quando uma tela dele passa a usar o cadastro. Ficam fora: `auth`, `conta`,
`versao`, `whatsapp` e `interno/whatsapp`.

A migração foi feita em três PRs (Estoque, Compras e o restante). O app ainda não estava em produção, então não houve cliente
antigo para manter.

# 0012 — Compras

**Status:** aceita (as três fases implementadas)

## Decisão
Módulo `Compras` (pasta própria em Domain, Application e Infra/Services, ADR 0006). Compras é só **registro**: o documento que explica por que as contas a pagar existem. **Não movimenta estoque, não custeia produto e não controla fabricação** (domain brief, seção 4). Fornecedor, condição de pagamento e Financeiro já existem e não mudam; Compras só os usa.

### Compra
- **Compra** (`CMP`, numeração sequencial por empresa, como as demais): fornecedor (obrigatório), data, nº do documento do fornecedor (NF ou pedido, opcional), condição de pagamento, categoria financeira (de despesa), desconto, frete e outras despesas, observação e status `Registrada` ou `Cancelada`. O **total** é `soma dos itens − desconto + frete` e fica gravado, porque a compra não se edita depois de registrada (ver abaixo).
- **ItemDeCompra:** descrição, unidade, quantidade (até 3 casas), valor unitário (até 4 casas, para tecido a R$ 12,3456 o metro) e total do item (arredondado em centavos).
- Os itens são **texto livre**. O que se compra (tecido, elástico, linha, embalagem) não é Produto/SKU, que são os pijamas do catálogo (ADR 0007). Ligar o item ao catálogo só faria sentido com estoque, e isso está fora do escopo.
- **Uma categoria por compra**, não por item: ratear os títulos entre categorias complicaria o financeiro sem pedido real. Se a compra mistura despesas, registra-se em duas compras.

### Gera as contas a pagar
Registrar a compra gera as contas a pagar (uma por parcela, pela condição de pagamento, a partir da data da compra) com origem `Compra` + id da compra (`IContaPagarService.CriarDeOrigemAsync`, que o ADR 0010 já deixou pronto). A compra e os títulos saem **na mesma transação**: ou saem os dois ou nenhum, e o número `CMP` não deixa buraco. Para isso `TituloService.GravarAsync` passou a **participar da transação que já estiver aberta** em vez de abrir uma nova.

O fornecedor, a condição e a categoria são validados por quem gera os títulos (as mesmas regras do lançamento manual); a compra devolve o mesmo campo e a mesma mensagem.

### Não se edita: cancela e refaz
Compra registrada não tem edição. Errou, cancela e registra de novo. Editar exigiria reconciliar títulos que podem já ter baixa. O cancelamento exige **motivo** e cancela os títulos da compra (`IContaPagarService.CancelarDeOrigemAsync`), mas **só se nenhum tiver baixa**: havendo, a resposta é 409 pedindo para estornar as baixas antes (a regra de `Titulo.Cancelar`). A compra cancelada continua na lista, com o motivo e a data.

Cancelar um título solto da compra, pela tela de contas a pagar, continua permitido (é o mesmo cancelamento de qualquer título); a compra não muda. O que não se faz é cancelar a compra com título baixado.

### API
`/api/compras`: listar (busca por fornecedor e documento; filtros `status`, `fornecedorId` e período `data`), obter (com itens e parcelas), registrar e cancelar. O detalhe traz as parcelas (referência, vencimento, valor, saldo e status), lidas das contas a pagar de origem `Compra`.

## Fases
1. **Backend:** domínio, migration (RLS e numeração), serviço, controller, testes e contrato OpenAPI.
2. **Desktop:** menu do módulo, lista, formulário com grade de itens e prévia das parcelas, cancelamento e link de origem nas contas a pagar.
3. **Consultas e pagamento à vista:** compras por fornecedor, resumo no cadastro do fornecedor e baixa na hora.

## Como ficou
- **Pagar na hora (fase 3):** `CompraRequest.PagarAgora` (conta de onde sai o dinheiro e, se quiser, o meio). Só vale para compra **à vista**: condição de uma parcela que vence na data da compra (se a data cai no fim de semana, o vencimento vai para a segunda-feira, e a compra continua valendo como à vista). A baixa sai na mesma transação, na data da compra, pelo valor inteiro: se a conta não existe, nada é gravado. Em condição a prazo, a resposta é 400.
- **Consultas** (`IConsultasDeComprasService`, separado do serviço de registro): `GET /api/compras/por-fornecedor?de&ate` (padrão: do começo do mês até hoje; no máximo 366 dias; só compras registradas, do maior total para o menor) e `GET /api/compras/fornecedor/{id}/resumo` (quantas compras, total e a última, na história toda).
- **Desktop** (`features/compras/registros`): Compras › Operações › **Nova compra** (uma aba com o diálogo, como nos títulos), Registros › **Compras** (lista com filtros de período e situação; Enter ou "Abrir" mostra a compra, os itens e as parcelas, e dali se cancela com o motivo) e Relatórios › **Compras por fornecedor**. A grade de itens anda por Enter (no último campo abre outra linha). A prévia das parcelas repete a conta do servidor (centavos com o resto na última; vencimento em fim de semana vai para a segunda-feira), mas quem vale é o servidor.
- **Link de origem:** na lista de contas a pagar, o título que nasceu de uma compra ganha "Abrir a compra" (rota `compras/compras/{id}`, em aba própria). No cadastro do fornecedor há a seção "Compras" (`ResumoDeCompras`), que lê a API direto, como a posição financeira.
- As features não se importam: Compras lê fornecedores, contas, meios e categorias de despesa direto da API (`registros/api.ts`).

## Fora de escopo por ora
Estoque e custo médio (`Produto.Custo` segue manual), pedido de compra e cotação, recebimento parcial, devolução ao fornecedor, importação de XML de NF-e de entrada (é do Fiscal, ADR 0005), anexo da nota (foto ou PDF; o ADR 0008 já serve se for preciso), vínculo dos itens com o catálogo e rateio entre categorias.

## Em aberto
- Nada por ora. Anexo da nota, estoque e vínculo com o catálogo seguem fora de escopo.

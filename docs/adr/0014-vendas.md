# 0014 — Vendas

**Status:** aceita (backend e desktop implementados)

## Decisão
Módulo `Vendas` (pasta própria em Domain, Application e Infra/Services, ADR 0006), sobre a fundação do [ADR 0013](0013-fundacao-de-vendas.md): estoque em lote, contas a receber por origem e configuração da empresa.

### Venda
- **Venda** (`VEN`, numeração por empresa): cliente **ou** revendedor (o revendedor entra pelo acerto de ficha), data, origem (balcão, WhatsApp, ficha ou encomenda), tipo de preço (varejo ou atacado), desconto da venda, total gravado, observação e status `Gerada` ou `Cancelada`. **Sem cliente é consumidor final** (decisão 1 do escopo): por isso a conta a receber deixou de exigir pessoa quando nasce de um documento (a lançada à mão continua exigindo uma).
- **ItemDeVenda:** SKU (produto × tamanho), quantidade, **preço copiado no dia** (o do produto, varejo ou atacado, se o item não traz preço), desconto em reais do item e total. Cada item guarda a **origem** (estoque, encomenda ou ficha) e o item de origem, para o cancelamento devolver a peça ao lugar certo. Por aqui só entram itens de estoque; ficha e encomenda geram a venda nos seus ADRs.
- **Não há tabela de pagamento.** Os pagamentos são as contas a receber da venda (origem `Venda`), que já guardam meio, parcelas, bandeira, taxa e líquido previsto.

### Registrar (uma transação)
1. Confere itens, cliente, meios e totais.
2. Reserva o número `VEN`.
3. Dá a saída do estoque em lote (`IMovimentadorDeEstoque`). Sem saldo: recusa com 409 dizendo quais tamanhos, **salvo** se a empresa permite vender sem estoque (o saldo fica negativo).
4. Cria as contas a receber de cada pagamento. Dinheiro e PIX (meio que **não aguarda conciliação**) são **recebidos na hora**, na conta do meio, com baixa automática; cartão e boleto ficam a receber.
5. Grava a venda.

Os pagamentos **somam exatamente o total** (sem crediário), em qualquer origem. Se qualquer passo é recusado, nada é gravado e o número não deixa buraco. Meio de recebimento imediato **sem conta** é recusado, com a instrução de configurar o meio.

**Meio em que o cliente paga a taxa** (`QuemPagaATaxa.Cliente`, cartão) **ainda não é tratado**: a venda recusa. Cobrar a taxa a mais muda o total cobrado e a nota, e fica para uma decisão própria.

### Cancelar (uma transação)
- Exige motivo. Estorna as baixas automáticas (o dinheiro recebido na hora) e cancela as contas a receber; **se algo foi recebido depois** (à mão ou pela conciliação do cartão), recusa com 409 até estornar essas baixas, a mesma regra de Compras.
- Devolve cada peça ao estoque (movimentação `Devolucao`, ligada à venda).
- Venda com peça de ficha ou de encomenda só se cancela pelo documento de origem (ADRs seguintes).
- Não há edição: cancela e refaz. Devolução parcial de peça fica fora (cancela e refaz, ou entrada manual no Estoque).

### API
`/api/vendas`: listar (busca por cliente e pelo **número**, `VEN-000001` ou `1`; filtros `status`, `origem`, `clienteId` e período `data`), totais (vendido e cancelado, com peças), obter (com itens, pagamentos e o resumo bruto, taxa, líquido e previsão de recebimento), registrar e cancelar. `GET /api/vendas/produtos?busca=` traz, para o PDV, os produtos ativos com preços, foto e saldo por tamanho (no máximo 30). Consultas: `por-produto?de&ate` (padrão: do começo do mês até hoje; máximo 366 dias) e `pessoa/{id}/resumo`. A configuração fica em `/api/vendas/configuracao`.

### Desktop (`features/vendas`)
Vendas › **Nova venda** (aba, orientada a busca e teclado: busca por referência ou nome, quantidades por tamanho com Enter, carrinho com preço e desconto por item, pagamentos múltiplos que fecham com o total), **Vendas** (lista com totais, detalhe e cancelamento), **Configurações de venda** (a política de estoque, o alerta e as mensagens) e o relatório **Vendas por produto**. O cadastro do cliente e do revendedor mostra quanto já compraram.

## Fora de escopo por ora
Taxa paga pelo cliente, devolução parcial, crédito do cliente, edição de venda, desconto por regra (tabela de preços), impressão de cupom e leitor de código de barras (decisões do domain brief).

## Troco

No dinheiro se pode receber mais que o devido. O pagamento continua valendo o líquido (é o que abate o título e entra no caixa) e o **troco fica na baixa do título** (título de 200, entregou 250, troco 50), tanto no recebimento na hora quanto na baixa feita em Contas a receber, que mostra as colunas **Pago** e **Troco**. A venda mostra a soma dos trocos dos seus títulos; estornar a baixa tira o troco junto.

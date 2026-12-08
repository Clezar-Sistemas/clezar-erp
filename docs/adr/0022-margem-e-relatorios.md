# 0022. Margem e relatórios de gestão

Data: 2026-12-08. Situação: aceita.

## Contexto
O sistema sabia quanto se vendeu, mas não quanto se ganhou, nem quanto dinheiro está parado em estoque.

## Decisão
- O item de venda guarda o `custo_unitario` do produto no dia da venda, como já guarda o preço. Mudar o custo depois não muda a margem passada.
- Produto sem custo (ou custo zero) não tem margem: o relatório mostra "sem custo" e diz quantos ficaram fora da soma, em vez de tratar o custo como zero.
- O desconto sobre a venda toda é repartido pelos itens na proporção de cada um; a devolução abate peças, valor e custo.
- "Por meio de pagamento" soma o que as vendas geraram a receber (recebido ou não), não o caixa.
- A posição do estoque conta os dias sem vender a partir da última venda ou, sem venda, do cadastro do produto.
- Os relatórios são consultas sobre o que já está gravado; não há tabela de resumo.

## Consequências
Vendas anteriores a esta mudança não têm custo (o sistema ainda não está em produção, então não há o que preencher).

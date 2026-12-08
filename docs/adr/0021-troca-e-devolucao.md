# 0021 — Troca e devolução de venda

**Status:** aceita (backend e desktop implementados)

## Decisão
A devolução é um documento próprio (`DevolucaoDeVenda`, `DEV`) sobre uma venda gerada. Como o acerto de ficha e a entrega de encomenda são vendas, ela também cobre a devolução depois do acerto e depois da entrega.

### Peças
- Item do estoque volta ao estoque.
- Item de ficha deixa de constar como vendido, passa a devolvido e volta ao estoque.
- Item de encomenda volta ao estoque ou, à escolha (`VoltarParaEncomenda`), volta à encomenda como pronto e não entregue.

### Dinheiro
O valor das peças é o que elas valeram na venda, com o desconto da venda repartido (voltando tudo, fecha com o total). Ele:
1. paga o que se leva no lugar (a **venda de troca**); se a troca vale mais, o cliente paga a diferença;
2. o que sobrar **abate o a receber** da venda, do vencimento mais distante para o mais próximo, sem mover dinheiro;
3. o resto **sai de uma conta** (lançamento `Devolucao` no extrato).

Não há crédito do cliente (fora de escopo). No Resultado por categoria, o dinheiro devolvido aparece na linha "Devoluções de venda"; os totais de vendas, Vendas por produto e o resumo do cliente descontam o que voltou.

### Limites
- A venda com devolução, e a venda de troca, **não se cancelam**: corrige-se com outra devolução.
- A devolução não se edita nem se cancela.
- Abater um título de cartão reduz o previsto aqui; o estorno na maquininha é feito fora do sistema.

### API e tela
`POST /api/vendas/{id}/devolucoes`; o detalhe da venda traz as devoluções, o devolvido por item e o saldo a receber. No desktop, **Trocar ou devolver** no detalhe e no botão direito da lista.

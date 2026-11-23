# 0013 — Fundação de Vendas, Fichas e Encomendas

**Status:** aceita (fundação implementada; Vendas, Fichas e Encomendas virão em ADRs próprios)

## Contexto
Vendas, Fichas e Encomendas se apoiam umas nas outras: o acerto de uma ficha gera uma venda, a encomenda vira venda ao ser entregue, e cancelar uma venda devolve cada item ao lugar de origem. Antes de qualquer um deles, Estoque, Financeiro e a configuração da empresa precisam de algumas peças comuns.

## Decisão

### Configuração de vendas da empresa
`ConfiguracaoDeVendas` (`Domain/Entities/Vendas`): **uma linha por empresa** (índice único em `empresa_id`), criada na primeira gravação; sem ela, valem os padrões. Guarda:
- **Política de estoque** (as três flags do legado): permitir venda sem estoque (padrão: não), avisar na venda (sim) e destacar os tamanhos sem saldo (sim). As duas últimas são de tela; só a primeira muda o que a API aceita.
- **Alerta de encomenda:** quantos dias antes da previsão ela passa a "próxima do prazo" (padrão 3; de 0 a 60).
- **Mensagens de WhatsApp** de encomenda parcial e concluída (até 500 letras; vazia volta ao texto padrão; `{cliente}` e `{referencia}` são trocados na hora de enviar).

API: `GET` e `PUT /api/vendas/configuracao`. A tela do desktop entra junto com Vendas (Vendas › Cadastros).

### Estoque
- **Origem na movimentação:** `MovimentacaoEstoque` ganha `OrigemTipo` e `OrigemId` (uma venda, uma ficha...), vazios nos lançamentos à mão.
- **Tipo `Devolucao`:** volta ao saldo o que tinha saído (peça devolvida da ficha, venda cancelada). Só os documentos lançam; o endpoint manual continua aceitando apenas entrada, saída e ajuste.
- **Saldo pode ficar negativo.** O banco deixa de impor `quantidade >= 0` (no saldo) e `saldo_apos >= 0` (na movimentação), porque a empresa pode permitir vender sem estoque. O que recusa o negativo é o serviço: o lançamento manual (`EstoqueService.MovimentarAsync`) continua estrito, e o lote dos documentos recebe a decisão de quem chama (`permitirSaldoNegativo`, vinda da configuração). Um teste de cada caminho cobre isso.
- **`IMovimentadorDeEstoque`:** aplica um **lote** de saídas, entradas e devoluções de SKUs de produtos diferentes. Exige uma transação aberta pelo chamador (como a numeração) e lança tudo ou nada. Confere o saldo **depois do lote inteiro** (o mesmo SKU em duas linhas conta uma vez), devolve quais SKUs não têm saldo, e duas vendas ao mesmo tempo no mesmo SKU não se atropelam: a segunda recebe conflito (token de concorrência do saldo) e o chamador desfaz a transação e repete.

### Financeiro (contas a receber por origem)
`IContaReceberService` ganha, como o a pagar já tinha:
- **`CriarDeOrigemAsync`:** lança os títulos ligados à origem (`Venda`, `Encomenda`, `Ficha`).
- **`BaixarDaOrigemAsync`:** baixa na hora, como parte do documento (dinheiro e PIX da venda). A baixa nasce **automática** (`Baixa.Automatica`).
- **`CancelarDeOrigemAsync`:** cancela os títulos da origem. Estorna antes as baixas **automáticas**; se algum título tem outra baixa (lançada depois, à mão ou pela conciliação), não cancela nenhum e responde que é preciso estornar essas antes (a mesma regra de Compras). Exige motivo.
- **`TransferirOrigemAsync`:** passa títulos de uma origem para outra (a encomenda que vira venda), mantendo baixas e conciliação; aceita uma lista de títulos para transferir só parte.

**Não há tabela de pagamento da venda nem da encomenda.** Os títulos são a fonte da verdade: já guardam meio, parcelas, bandeira, taxa e líquido previsto. Isso resolve a duplicação "pagamento de venda e de encomenda" criticada no domain brief.

### Numeração
`VEN`, `ENC` e `FIC` já existem no `TipoDeNumeracao`.

## Regras comuns dos três módulos (valem nos ADRs seguintes)
- **Sem edição:** venda, ficha e encomenda registradas se cancelam e se refazem (a produção e a entrega da encomenda são operações próprias, não edição).
- **Cancelar devolve cada item ao lugar de origem** (estoque, ficha ou encomenda).
- **Devolução parcial de peça** e **crédito do cliente** ficam fora; a devolução vira cancelamento e nova venda, ou uma entrada manual no Estoque.
- O documento, o estoque, os títulos e as baixas automáticas saem **na mesma transação**.

## Fora de escopo por ora
Tela de configuração (entra com Vendas), depósitos e locais de estoque, crédito do cliente, devolução parcial.

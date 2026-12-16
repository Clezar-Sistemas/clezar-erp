# 0016 — Encomendas

**Status:** aceita (backend e desktop implementados)

## Decisão
Módulo `Encomendas` (pasta própria em Domain, Application e Infra/Services, ADR 0006), sobre a fundação ([ADR 0013](0013-fundacao-de-vendas.md)), as Vendas ([ADR 0014](0014-vendas.md)) e as Fichas ([ADR 0015](0015-fichas.md)).

### Encomenda
- **Encomenda** (`ENC`): cliente (obrigatório), data do pedido, **previsão de entrega**, observação e status `Aberta`, `EmProducao`, `Pronta`, `Entregue` ou `Cancelada`, conferido pelo que há nos itens (nada fabricado; produção marcada, ou algo fabricado ou entregue; tudo fabricado; tudo entregue).
- **ItemDeEncomenda:** SKU, quantidade **solicitada**, **fabricada** e **entregue** (o banco garante `entregue ≤ fabricada ≤ solicitada`) e o preço combinado, copiado (o de varejo do produto, se o pedido não traz preço). **Disponível** é o fabricado ainda não entregue.
- **Produção e entrega são estados independentes**, por item e em várias etapas. **O fabricado não entra no estoque**: fica reservado para o cliente.
- **Item do estoque** (`do_estoque`): a peça já existe. Nasce pronta (fabricada = solicitada) e não passa por produção; uma encomenda só com itens assim nasce `Pronta`. Ver "Peça separada do estoque".
- **Não há tabela de pagamento.** O sinal e o restante são contas a receber (origem `Encomenda`).

### Pedido (uma transação)
Número `ENC`, o sinal, o restante e a conferência das peças a separar. Os `Pagamentos` são o sinal (podem ser nenhum, ou cobrir tudo): dinheiro e PIX são recebidos na hora, na conta do meio (baixa automática); cartão e boleto ficam a receber. **O que falta vira conta a receber** vencendo na previsão de entrega (ou em `VencimentoDoRestante`). Nada sai do estoque. Os meios seguem as regras da venda (ADR 0014), inclusive recusar o meio em que o cliente paga a taxa; o recebimento dos pagamentos é o mesmo código (`RecebimentoDoDocumento`).

### Peça separada do estoque
O saldo é o físico e não muda no pedido. **Separado** é o que os itens do estoque ainda não entregaram (encomendas não canceladas); **disponível** é saldo menos separado. A reserva é calculada, não gravada.

- Sem a política "vender sem estoque", venda, ficha e outra encomenda não levam peça separada; a recusa diz quantas estão separadas.
- **Entrega:** a saída de estoque acontece aqui, ligada à venda. Cancelar a venda devolve a peça ao estoque, separada de novo.
- **Cancelar a encomenda** só libera a peça (`GerarEstoque` vale apenas para o produzido).
- Ajuste manual no Estoque continua livre.
- Quem separa ou tira peça disponível faz fila numa trava por empresa (`pg_advisory_xact_lock`). O estoque não conhece a encomenda: `IReservasDeEstoque` é um contrato do Estoque, implementado em Encomendas.
- Saldos e busca de produtos trazem `reservado`; o envio por WhatsApp e o catálogo em PDF consideram o disponível.

### Produção
**Marcar como iniciada** (`POST /api/encomendas/{id}/iniciar-producao`) marca a encomenda aberta como em produção antes de haver peça pronta, e `desfazer-producao` volta para aberta enquanto nada foi fabricado nem entregue. A data fica em `ProducaoIniciadaEm`. É opcional: registrar produção já move a encomenda.

**Produção** (Encomendas › Produção) junta numa grade só tudo o que falta fabricar, da entrega mais próxima para a mais distante: digita-se o que ficou pronto em várias encomendas e salva-se de uma vez (uma chamada por encomenda), com **Tudo pronto** por encomenda. A fila do Início, o detalhe e o botão direito abrem essa tela. Correção para menos é o número negativo.

`POST /api/encomendas/{id}/producao`: por item, quanto foi fabricado agora (positivo soma; negativo corrige, nunca abaixo do já entregue e nunca acima do pedido).

### Entrega = venda (uma transação)
`POST /api/encomendas/entregas`: gera **uma venda** do cliente (origem `Encomenda`, tipo varejo) que **consolida peças de uma ou mais encomendas dele** (só o fabricado e ainda não entregue) **e, se houver, peças avulsas do estoque** (dão saída de estoque, como as separadas na encomenda; as produzidas não, porque nunca entraram nele). A venda soma o entregue de cada item e a encomenda reconfere o status.

**O sinal vai junto, e não se cobra duas vezes.** Os recebíveis das encomendas passam para a venda (`TransferirOrigemAsync`, mantendo baixas e conciliação), **uma encomenda inteira por vez e só enquanto cabem no total da venda**: o que passa para a venda conta como já cobrado (`ValorJaCoberto`), e os `Pagamentos` da entrega cobrem só o que sobra. **O que não cabe fica na encomenda para a próxima entrega.** Exemplo: encomenda de R$ 250 com sinal de R$ 100, entrega parcial de R$ 100: o sinal fica na encomenda (250 > 100) e a venda é cobrada por inteiro; na entrega que fecha o pedido, os R$ 250 passam para a venda.

### Cancelar
- **Encomenda** (só **sem entrega**): cancela o a receber (estorna o sinal recebido na hora; **se algo foi recebido depois**, à mão ou pela conciliação, recusa com 409 até estornar) e, com `GerarEstoque`, o fabricado vira **entrada de estoque**; sem ele, é descartado. Exige motivo.
- **Venda da entrega:** cancela-se pela venda (ADR 0014). `IOrigemDosItensDeVenda` devolve as peças à encomenda (voltam a "fabricadas, não entregues") e ela reconfere o status. Como os recebíveis foram para a venda, **o sinal é estornado junto** com ela (ou exige estornar as baixas posteriores, a mesma regra).

### Prazos e mensagens
- **Atrasada** é a encomenda em andamento (aberta, em produção ou pronta) com a previsão vencida; **próxima do prazo**, a que vence dentro dos `DiasDeAlertaDeEncomenda` da configuração (ADR 0013). O servidor calcula o prazo e filtra (`prazo=atrasada|proxima`) **antes da paginação**.
- O detalhe traz a **mensagem de WhatsApp** pronta para o cliente (a de "parcial" ou a de "pronta", conforme o status, com `{cliente}` e `{referencia}` trocados) e o telefone dele; o envio é o do ADR 0018 (WhatsApp automático): a mensagem entra na fila de um número conectado e sai sozinha.

### API
`/api/encomendas`: listar (busca por cliente e pelo **número**, `ENC-000001` ou `1`; filtros `status`, `clienteId`, `prazo` e o período `previsao`; ordem padrão: previsão mais próxima), totais (em andamento, atrasadas, próximas, peças e valor a entregar), obter (itens, recebíveis, entregas e a mensagem), registrar, produção, entregas e cancelar.

### Desktop (`features/encomendas`)
As operações saem também do **botão direito** na lista e na fila do Início (marcar como iniciada, registrar o que ficou pronto, marcar tudo como pronto, entregar, avisar, histórico e cancelar); a ação que não cabe fica apagada, com o motivo. Marcando várias, dá para colocá-las em produção juntas.

Encomendas › **Nova encomenda** (aba: cliente, previsão, itens com preço e de onde saem, estoque ou produção, e o sinal; o que há livre já entra como estoque), **Encomendas** (lista com totais e destaque de atrasadas e próximas do prazo; o detalhe leva a **Registrar o que ficou pronto** (a tela de Produção), **Fazer a venda** e **Cancelar**, e a **Avisar pelo WhatsApp**).

### A entrega é abrir a venda
**Fazer a venda** (na encomenda, na lista, na fila) e a operação **Fazer a venda da encomenda** (em Vendas e em Encomendas, pelo número) abrem a tela de venda já preenchida com o cliente, a observação e as peças prontas. Se nem tudo está pronto, o sistema avisa e, confirmado, leva só o que está; sem nada pronto, não abre. Nas linhas da encomenda o preço é o do pedido e a quantidade não passa das prontas; peças do estoque se juntam pela busca, e outras encomendas (do mesmo cliente ou não) pelo número. O registro continua sendo `POST /api/encomendas/entregas`. No desktop, quem junta as duas features é `app/entrega`.

## Fora de escopo por ora
Edição da encomenda, entrega com sinal maior que a venda (o excedente ficaria como crédito do cliente, que está fora de escopo: o sinal só passa para a venda quando cabe), taxa paga pelo cliente, devolução parcial depois da entrega e consolidar encomendas de clientes diferentes.

## Peça sob medida e observação por item

O cliente pode pedir o que não está no cadastro (um tecido próprio, por exemplo). O item fica **sem SKU**, com descrição, tamanho livre (opcional) e preço obrigatório; é sempre para produzir e **nunca movimenta estoque** (nem na entrega, no cancelamento ou na devolução). A venda da entrega copia a descrição e o tamanho, e a peça fica fora do relatório por produto. Todo item (do cadastro ou não) aceita uma observação de até 300 letras, mostrada na produção, na entrega e no pedido impresso. Não se cria produto genérico para isso, para não sujar o catálogo.

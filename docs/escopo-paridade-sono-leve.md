# Escopo — o que falta do sono-leve (e o que já estava adiado nos ADRs)

Levantado em 2026-11-24 comparando o legado (`sono-leve`) com o ClezarERP. O que o legado tinha e o ClezarERP já cobre não está aqui.

## Fora deste escopo (decidido)

- **Atalhos de teclado:** precisam ser estruturados antes (no legado ficaram desorganizados). Só o Ctrl/⌘+K da busca continua.
- **Fiscal** e **PDV:** ficam para depois (ADR 0005; o PDV é outro sistema).
- **Tipos e subtipos de produto:** o catálogo segue com Grade, Modelo e SKU (ADR 0007).
- **Login pelo Tailscale:** segue JWT (ADR 0003).

## Ordem sugerida

| # | Entrega | Peso | Depende de | Situação |
|---|---|---|---|---|
| 1 | Auditoria e histórico | pequeno | nada | feito (2026-11-24) |
| 2 | Painel do Início (produção, vendas do dia, leitura do período) | médio | nada | feito (2026-11-24) |
| 3 | Comissão padrão do revendedor | pequeno | nada | feito (2026-11-24) |
| 4 | Edição de ficha, encomenda e venda (venda: só dados sem dinheiro/estoque) | grande | 1 (para rastrear as edições) | feito (2026-12-08, [ADR 0023](adr/0023-edicao-de-ficha-encomenda-e-venda.md)) |
| 5 | Devolução parcial depois do acerto e da entrega | médio | 4 | feito (2026-12-08, com troca: [ADR 0021](adr/0021-troca-e-devolucao.md)) |
| 6 | ~~Crédito do cliente~~ | — | — | **fora do escopo** (decidido em 2026-11-24) |
| 7 | Romaneio da ficha (impressão) | pequeno | nada | feito (2026-12-08, com pedido e recibo) |
| 8 | Venda aplicar a taxa de cartão quando o meio diz que o cliente paga | pequeno | nada | feito (2026-11-24; só venda, acerto de ficha e entrega de encomenda) |
| 9 | Encomendas de clientes diferentes numa entrega | médio | nada | feito (2026-11-24) |

## 1. Auditoria e histórico

**Já existe:** a entidade `AuditLog` (empresa, usuário, entidade, id, ação, alterações em JSON) é gravada a cada `SaveChanges`. Falta consultar.

- **Backend:** `GET /api/administracao/auditoria` (administrador da empresa), paginado, com filtros por usuário, entidade, ação, período e id da entidade. Resposta traz o nome do usuário e as alterações por campo (antes e depois). Só leitura: o log continua imutável.
- **Desktop:** Administração › **Auditoria** (lista + detalhe das alterações). Nos detalhes de venda, ficha, encomenda e conta, um atalho **Ver histórico** que abre a auditoria já filtrada pelo registro.
- **Cuidado:** os campos sensíveis (senha, token) não podem aparecer no JSON; conferir o que o interceptor grava hoje. A tabela é com RLS (`empresa_id` nulo = operação de sistema, que a empresa não vê).
- **Pronto quando:** dá para responder "quem alterou esta venda, quando e o que mudou" sem abrir o banco.

## 2. Painel do Início

> **Feito.** Em vez do endpoint `/api/inicio/resumo`, o painel usa os endpoints que já existiam (listagem de encomendas e vendas, totais de contas a receber e a pagar), sem backend novo. Se ficar lento com muito volume, vale criar o resumo agregado.

Hoje o Início tem só o calendário de entregas e "Encomendas do dia". Do sono-leve entram:

- **Fila de produção:** encomendas em andamento ordenadas pela previsão, com ações direto no painel: registrar produção (parcial ou total) e abrir a entrega ("Vender encomenda"). Reaproveita `POST /api/encomendas/{id}/producao` e a tela de entrega.
- **Vendas:** lista das vendas do período (hoje, ontem, 7 dias, 30 dias ou este mês), com totais, ritmo por dia e recebimento por meio.
- **Leitura do período:** faturamento, a receber e a pagar no período escolhido, vindos do Financeiro.
- **Backend:** um endpoint de resumo (`/api/inicio/resumo?de&ate`) para não disparar muitas requisições; a fila de produção usa a listagem de encomendas com `prazo`/`status`.
- **Desktop:** o Início passa a ter abas ("Principal", "Produção", "Financeiro"). O calendário atual vira a aba principal.
- **Pronto quando:** o dia de trabalho (o que produzir, o que entregar, o que entrou) se resolve sem sair do Início.

## 3. Comissão padrão do revendedor

- **Backend:** `Revendedor.ComissaoPadrao` (0 a 100, opcional), migration com RLS já herdada. Ao criar a ficha, a comissão da ficha nasce com esse valor; continua editável na ficha.
- **Desktop:** campo no cadastro do revendedor; a Nova ficha já vem preenchida.
- **Pronto quando:** o revendedor com comissão fixa não precisa digitá-la a cada ficha.

## 4. Edição de ficha, encomenda e venda

Hoje só se cria e se cancela. Regra proposta, para não corromper estoque e financeiro:

- **Ficha:** só **aberta e sem acerto**. Pode trocar revendedor, prazo, comissão, observação e itens; a diferença de itens gera movimento de estoque (saída ou devolução).
- **Encomenda:** sem entrega pode mudar tudo (cliente, previsão, itens, preço), respeitando `entregue ≤ fabricada ≤ solicitada`. Com entrega, só previsão e observação. O a receber (sinal e restante) é recalculado.
- **Venda:** a decisão mais sensível (pergunta aberta 6 do domain-brief). Proposta: editar só dados que não mexem em dinheiro nem estoque (observação, cliente, data); mudar itens ou pagamentos continua sendo **cancelar e refazer**. Se quiser edição completa, é "estornar tudo e relançar" dentro de uma transação, e vira entrega própria.
- **Técnico:** token de concorrência (xmin) nas três entidades, para duas pessoas editando; toda edição passa pela auditoria (item 1).
- **Desktop:** o formulário de "Nova X" ganha o modo edição, a partir do detalhe.

## 5. Devolução parcial depois do acerto e da entrega

- **Ficha:** devolver peças que o revendedor já tinha vendido no acerto. Gera movimento de estoque (devolução), reduz o vendido na ficha e **abate a venda do acerto** (estorno parcial: baixa ou cancela as contas a receber na proporção).
- **Encomenda:** devolver peças já entregues; as peças voltam a "fabricadas, não entregues" ou entram no estoque, à escolha.
- **Regra comum:** exige motivo, não passa do que foi vendido ou entregue, e o estorno financeiro segue a regra de Compras (se algo foi recebido depois, recusa com 409 até estornar as baixas).
- **Pronto quando:** uma devolução fora do acerto deixa estoque, ficha e financeiro coerentes.

## 6. Crédito do cliente

Hoje o sinal só passa para a venda quando cabe. Com crédito, o excedente fica como saldo do cliente.

- **Modelo:** `CreditoDoCliente` (lançamentos: origem, valor, saldo), nunca um campo solto no cliente. Movimentos: gerado (sinal excedente, devolução paga a crédito), usado (como meio de pagamento na venda) e estornado.
- **Venda e encomenda:** novo meio de pagamento "Crédito do cliente", limitado ao saldo.
- **Desktop:** saldo e extrato de crédito no cliente.
- **Atenção:** o domain-brief diz que não está claro como o crédito nascia no legado. Depende da decisão 1.

## 7. Romaneio da ficha

- Impressão (PDF pelo Electron) da remessa: revendedor, data, prazo, itens por tamanho, quantidades e total no atacado, com linha de assinatura.
- Reaproveitar o padrão de impressão que já houver no desktop; se não houver, definir um único componente de impressão antes (serve para encomenda e venda também).

## 8. Taxa de cartão paga pelo cliente

> **Feito.** No meio em que o cliente paga a taxa, o valor digitado é o da venda e o título nasce com valor ÷ (1 − taxa), então a empresa recebe o valor da venda inteiro. O título guarda `TaxaRepassadaAoCliente`; o resumo da venda traz `AcrescimoDaTaxa`. Fica de fora o **sinal da encomenda** (continua recusando esse meio, com mensagem clara) e a conta a receber lançada à mão.

- Opção no pagamento: a taxa é repassada ao cliente (acréscimo no total) em vez de descontada do líquido da empresa.
- Mexe no cálculo de bruto, taxa e líquido já existente (ADR 0010); precisa de teste de arredondamento em centavos. Depende da decisão 2.

## 9. Encomendas de clientes diferentes numa entrega

> **Feito.** A venda continua sendo do cliente que retira (`ClienteId` da entrega). O backend deixou de recusar item de encomenda de outro cliente, e os recebíveis de cada encomenda passam para a venda como antes (o título guarda o cliente de quem pagou o sinal). No desktop, a entrega ganhou a seção "Levar também encomendas de outros clientes", com as que têm peça pronta. Cancelar a venda devolve as peças a cada encomenda.

- Hoje a entrega consolida encomendas de **um** cliente. Permitir vários só faz sentido se existir cobrança conjunta; proposta: **não implementar** sem um caso real e registrar a decisão. Depende da decisão 3.

## Decisões tomadas (2026-11-24)

1. **Crédito do cliente:** não implementar. O sinal maior que a venda continua passando para a venda só quando cabe.
2. **Taxa de cartão paga pelo cliente:** o meio de pagamento já tem o campo `QuemPagaATaxa` (Empresa ou Cliente), mas ele só é gravado: a venda não o usa. O item 8 passa a ser fazer a venda e o recebível aplicarem o acréscimo quando o cliente paga.
3. **Entrega com vários clientes:** o caso existe, então o item 9 entra: consolidar encomendas de clientes diferentes, com a cobrança conjunta. Falta definir de quem é a venda (do cliente que retira, com os demais como origem das peças).
4. **Edição de venda:** só dados sem dinheiro nem estoque (observação, cliente, data); itens e pagamentos seguem como cancelar e refazer.
5. **Armazenamento de imagens:** já coberto pela integração Cloudflare R2 em Administração › Integrações (ADR 0008 e 0011); sem tela nova.

## Como entregar

Um ADR por bloco grande (4 e 6 pedem ADR próprio), uma branch e um PR por item da tabela, na ordem acima. Cada item que mexe em endpoint ou DTO atualiza o contrato OpenAPI e o `schema.d.ts`; tabela nova com `empresa_id` chama `RowLevelSecurity.Aplicar` (skill `nova-migration`).

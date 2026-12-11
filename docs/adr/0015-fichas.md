# 0015 — Fichas

**Status:** aceita (backend e desktop implementados)

## Decisão
Módulo `Fichas` (pasta própria em Domain, Application e Infra/Services, ADR 0006), sobre a fundação ([ADR 0013](0013-fundacao-de-vendas.md)) e as Vendas ([ADR 0014](0014-vendas.md)). A ficha é **do revendedor, nunca do cliente**.

### Ficha
- **Ficha** (`FIC`): revendedor, data de envio, prazo de acerto (opcional), **comissão percentual** (0 a 100), observação e status `Aberta`, `Parcial`, `Finalizada` ou `Cancelada`. O status se confere pelo que há nos itens: sem acerto é aberta; com acerto e ainda com peça com o revendedor, parcial; sem peça com ele, finalizada.
- **ItemDeFicha:** SKU, quantidade **enviada**, **vendida**, **devolvida** e **transferida** (o que o acerto deixou com o revendedor e passou para uma nova ficha), mais o **preço de atacado do dia, copiado**. O **saldo** (o que está com o revendedor) é `enviada − vendida − devolvida − transferida` e nunca fica negativo (o banco confere).
- **AcertoDeFicha** e **ItemDeAcerto:** o histórico de cada acerto (dia, venda gerada, nova ficha e, por item, o vendido, o devolvido e o transferido).
- **Comissão:** é um percentual da **ficha** (a decisão 5 do escopo previa o percentual no cadastro do revendedor; ficou na ficha para não mexer no cadastro, e um padrão por revendedor pode vir depois). No acerto, vira **desconto** em cada item vendido.
- **Atualização (2026-12-09):** o preço de atacado já é o do revendedor, então as telas de ficha não pedem mais comissão: a ficha nova (e a aberta no acerto) vai com 0. O campo continua no servidor, e uma ficha antiga com comissão ainda a mostra e a desconta no acerto.

### Remessa
Número `FIC` e **saída do estoque** (origem `Ficha`) numa transação só. Vale a mesma política de venda sem estoque: sem saldo, 409 dizendo os tamanhos; com a política ligada, o saldo fica negativo. O mesmo SKU em duas linhas vira uma só.

### Acerto (uma transação)
`POST /api/fichas/{id}/acertos`: por item, quanto foi **vendido** e quanto foi **devolvido** (juntos, não passam do saldo). O que sobra continua com o revendedor.
1. **O vendido gera uma venda** de atacado para o revendedor (origem `Ficha`, itens com `OrigemItemId` da ficha, preço da ficha e comissão como desconto), pelo `IRegistradorDeVendaDeDocumento`. Os **pagamentos podem cobrir só parte** dela: **o restante vira conta a receber do revendedor**, vencendo em `VencimentoDoRestante` (obrigatório se sobra). A venda de ficha **não mexe no estoque**: as peças já saíram na remessa.
2. **O devolvido volta ao estoque** (`Devolucao`, ligada à ficha).
3. **Saldo mantido em nova ficha** (opcional): o que continuava com o revendedor passa para uma **nova ficha** (outro `FIC`, sem mexer no estoque), a antiga fica finalizada, e os itens novos pedidos saem do estoque. Prazo e comissão, se não vierem, são os da ficha acertada.
4. Ficha finalizada ou cancelada não aceita acerto (409).

### Cancelar
- **Ficha:** só a **aberta, sem nenhum acerto**: devolve todas as peças ao estoque. Depois de um acerto, o caminho é acertar o que sobrou devolvendo as peças.
- **Venda do acerto:** cancela-se pela venda (regra do ADR 0014). `IOrigemDosItensDeVenda` é o contrato que a venda usa para devolver cada peça ao lugar de origem; a implementação de Fichas tira as peças de "vendidas" e a ficha reconfere o status (uma finalizada volta a parcial). O que foi **devolvido ao estoque** no acerto continua devolvido.

### API
`/api/fichas`: listar (busca por revendedor e pelo **número**, `FIC-000001` ou `1`; filtros `status`, `revendedorId`, `situacao=atrasada` e os períodos `envio` e `prazo`), totais (em aberto, atrasadas, peças e valor com os revendedores), obter (itens e acertos), enviar, acertar, cancelar e `em-aberto-por-revendedor`. **Atrasada** é a aberta ou parcial com prazo vencido (calculada, nunca gravada).

### Desktop (`features/fichas`)
Fichas › **Nova ficha** (aba: revendedor, prazo, comissão e a busca de produtos por tamanho), **Fichas** (lista com totais e alerta de prazo; o detalhe mostra itens e acertos e leva a **Acertar** e **Cancelar**), o acerto por item (vendeu, devolveu e o que fica) com pagamentos, restante a receber e a opção de manter o saldo numa nova ficha, e o relatório **Fichas em aberto por revendedor**.

## Fora de escopo por ora
Comissão padrão no cadastro do revendedor, edição de ficha, devolução parcial depois do acerto, preço de atacado diferente por revendedor e impressão do romaneio.

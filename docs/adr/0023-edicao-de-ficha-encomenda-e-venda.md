# 0023. Edição de ficha, encomenda e venda

Data: 2026-12-08. Situação: aceita.

## Contexto
Só se criava e cancelava: um erro de digitação obrigava a refazer o documento inteiro.

## Decisão
Edita-se o que dá para mudar sem reescrever o que já aconteceu.

- **Ficha:** só a aberta, sem acerto. Muda tudo; a diferença das peças sai do estoque ou volta para ele, e o item que já estava mantém o preço.
- **Encomenda:** sem entrega, muda tudo, sem ficar abaixo do já fabricado. O sinal recebido não muda: total maior gera uma conta a receber da diferença; total menor abate o que há a receber, e é recusado se o recebido passar do novo total. Com entrega, só a previsão e a observação.
- **Venda:** só cliente (balcão e WhatsApp), data e observação. Peças e pagamentos continuam como cancelar e refazer, ou troca (ADR 0021). Mudar a data não move o que já entrou no caixa.
- **Concorrência:** a tela manda a `versao` que leu (xmin); se o documento mudou, a resposta é conflito. A edição sempre grava o documento, mesmo quando só os itens mudam.
- Cada edição é um serviço próprio (`IEdicaoDe...Service`), separado de registro, acerto e cancelamento, e passa pela auditoria.

## Abrir é editar (2026-12-16)
Não há botão **Editar** nas telas de venda, ficha e encomenda: o registro abre já editável no que a regra acima permite, com as operações no rodapé. Onde nada muda, abre como consulta. Com alteração por salvar, as operações esperam o salvar e sair pergunta antes.

## Consequências
Os documentos deixam de ser imutáveis; o histórico mostra quem mudou o quê.

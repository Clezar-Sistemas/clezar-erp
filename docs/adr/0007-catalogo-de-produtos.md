# 0007 — Catálogo de produtos

**Status:** aceita

## Decisão
**Produto é a REF** (referência): um pijama conjunto, já numa estampa/cor específica. Cores diferentes são REFs diferentes; não há camada de Modelo nem de Cor/Estampa.

```
Grade ──< Tamanho
Marca, Categoria, Coleção
      │
Produto (REF) ──< Sku (REF × Tamanho)
```

- **Sku** = Produto × Tamanho, gerado a partir da grade do produto. A grade se escolhe na criação e **não muda** depois; tamanho novo na grade gera Sku nos produtos dela, e tamanho removido leva os Skus junto (quando houver movimentação de estoque, remover tamanho já movimentado será recusado). É a unidade de saldo e de venda; sem código próprio. Estoque e venda contam conjuntos, sem ficha técnica de componentes.
- **Produto:** referência (digitada, nunca gerada, única por empresa), nome, marca (obrigatória), categoria, coleção, composição (cadastro próprio, como marca e coleção), flag aberto/fechado (atributo descritivo, sem efeito em estoque ou venda), grade, preço de varejo e de atacado, custo (manual, só para margem), ativo.
- **Preço no Produto.** O Sku só ganha preço próprio se a operação mostrar preço diferente por tamanho.
- **Categoria em árvore** de níveis ilimitados (`ParentId`, CTE recursiva), com limite técnico de profundidade. Nome único entre irmãos; ciclo impedido ao mover. Produto pode ficar em **qualquer** categoria; filtrar por uma categoria inclui as descendentes.
- **Grade/Tamanho:** a grade tem nome único por empresa e uma lista ordenada de tamanhos (nome único dentro da grade, até 30), salva por inteiro. A empresa **não** nasce com grades: ela é criada no contexto de administração, sem empresa na sessão, onde o app não grava dados de negócio (nem o RLS permitiria). Só os dados de exemplo (`infra/db/exemplo.sql`) trazem "Adulto" e "Infantil". Adicionar tamanho gera Skus novos; remover só sem movimentação (a regra entra junto com o Sku).
- **Inativar, não excluir:** Produto ou Sku com movimentação nunca é apagado.
- **O catálogo não tem saldo.** O saldo é do módulo Estoque: `SaldoEstoque` por Sku (uma linha, criada na primeira movimentação; Sku sem linha tem saldo zero), alterado só por `MovimentacaoEstoque`. A movimentação é um histórico que não se edita nem se apaga: guarda o Sku, o tipo (`EstoqueInicial`, `Entrada`, `Saida`, `Ajuste`), a variação com sinal e o saldo de depois. O saldo não fica negativo (saída ou ajuste maior que o saldo é recusado), **exceto** na saída de documento (venda, ficha) de empresa que permite vender sem estoque: ver [ADR 0013](0013-fundacao-de-vendas.md). O banco já não impõe `quantidade >= 0`: quem recusa o negativo é o serviço. Ajuste exige observação. Estoque inicial no cadastro vira uma movimentação `EstoqueInicial`, pelo nome do tamanho. Remover da grade um tamanho que já teve movimentação é recusado; o sem movimentação sai com o Sku. Por ora o estoque é um só por empresa, sem depósitos.
- Toda tabela com `empresa_id` e RLS (ADR 0002).

## Fora de escopo por ora
Código de barras/EAN, preço por tamanho, custo médio, tabela de preços, depósitos/locais de estoque, ligação com Compras (o registro de compra não movimenta estoque, ADR 0012).

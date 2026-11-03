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

- **Sku** = Produto × Tamanho, gerado a partir da grade do produto. É a unidade de saldo e de venda; sem código próprio. Estoque e venda contam conjuntos, sem ficha técnica de componentes.
- **Produto:** referência (digitada, nunca gerada, única por empresa), nome, marca (obrigatória), categoria, coleção, composição (texto livre), flag aberto/fechado (atributo descritivo, sem efeito em estoque ou venda), grade, preço de varejo e de atacado, custo (manual, só para margem), ativo.
- **Preço no Produto.** O Sku só ganha preço próprio se a operação mostrar preço diferente por tamanho.
- **Categoria em árvore** de níveis ilimitados (`ParentId`, CTE recursiva), com limite técnico de profundidade. Nome único entre irmãos; ciclo impedido ao mover. Produto pode ficar em **qualquer** categoria; filtrar por uma categoria inclui as descendentes.
- **Grade/Tamanho:** empresa nasce com "Adulto" e "Infantil", editáveis. Adicionar tamanho gera Skus novos; remover só sem movimentação.
- **Inativar, não excluir:** Produto ou Sku com movimentação nunca é apagado.
- **O catálogo não tem saldo.** O saldo é do módulo Estoque (`SaldoEstoque` por Sku, alterado só por `MovimentacaoEstoque`). Estoque inicial no cadastro vira uma movimentação de entrada.
- Toda tabela com `empresa_id` e RLS (ADR 0002).

## Fora de escopo por ora
Código de barras/EAN, preço por tamanho, custo médio, tabela de preços, cadastro de Composição.

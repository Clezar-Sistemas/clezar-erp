# 0017 — Importação de produtos por planilha

**Status:** aceita (backend e desktop implementados)

## Contexto
O brief previa a importação de produtos por CSV/XLSX (até 2.000 linhas, validação total antes de gravar, relatório de erros para baixar) e perguntava se haveria carga inicial dos dados do papel. A importação é o caminho dessa carga: clientes e produtos nascem no cadastro, e o estoque inicial entra como movimentação.

## Decisão
`POST /api/produtos/importacao` recebe o arquivo em base64 (como a importação de OFX) e `apenasValidar`. **A validação é a do cadastro**: cada linha passa pelo mesmo `IProdutoService.CriarAsync` que a tela usa, dentro de **uma transação** que só é confirmada se **todas** as linhas valem e não se pediu só validar; com qualquer erro (ou só conferindo), a transação é desfeita, inclusive o que foi criado pelo caminho. Não há uma segunda cópia das regras para ficar fora de sincronia.

### Arquivo
- **CSV** (`;`, `,` ou tabulação; UTF-8 ou Windows-1252, que é o que o Excel em português salva) e **XLSX** (a primeira aba; texto e números). O leitor é próprio (`LeitorDePlanilha`, sem dependência nova): o XLSX é lido do zip com leitor de XML sem DTD e com limite de tamanho.
- Até **5 MB** e **2.000 linhas de produto**. Acima disso, 400 com o motivo (divida em mais de um arquivo).
- Arquivo que não se consegue ler (formato, aspas abertas, cabeçalho sem as colunas obrigatórias, coluna repetida ou desconhecida) é 400; **erro de linha** vai no corpo (200), com linha e coluna.

### Colunas
Os nomes se leem sem acento, sem diferenciar maiúsculas e com `_` no lugar de espaço ("Preço Varejo" = `preco_varejo`). O acento sai por um mapa fixo, não por `Normalize`: o container do servidor (Alpine) roda o .NET sem ICU, onde a normalização não decompõe nada.
- **Obrigatórias:** `nome`, `marca`, `grade`, `preco_varejo`, `preco_atacado`.
- **Opcionais:** `referencia` (vazia gera a automática, `REF-00001`...), `categoria`, `colecao`, `composicao`, `fechado` (sim ou não), `custo` e uma `estoque_<tamanho>` por tamanho da grade (vira estoque inicial).
- Dinheiro à brasileira (`1.234,50`) ou com ponto decimal (`12.5`), de 0 a 999.999,99 e até 2 casas.

### Regras
- **Só cria produtos novos:** referência que já existe (no banco ou repetida na planilha) é erro; não há atualização em massa.
- **Marca, categoria, coleção e composição que não existem são criadas** (pelo nome), contadas no relatório; as desativadas são erro. Categoria é achada pelo nome, e dois nomes iguais em árvores diferentes são erro (ambíguo). A **grade tem de existir** (precisa dos tamanhos): erro com a instrução de cadastrá-la antes.
- Estoque num tamanho que a grade não tem (com quantidade maior que zero) é erro.
- O relatório traz, por problema, a **linha na planilha** (a do cabeçalho é a 1), a coluna e a mensagem, de **todas** as linhas, para corrigir de uma vez.

### Desktop
Estoque › Operações › **Importar produtos**: baixa o modelo, escolhe o arquivo, **confere** (nada é gravado), mostra o resumo e a tabela de erros (que se baixa em CSV) e só então libera **Importar**. Depois de importar, mostra o que foi criado.

## Fora de escopo por ora
Importar clientes, fornecedores e fotos; atualizar produtos que já existem; carga de saldo de produto já cadastrado (isso é movimentação de estoque); formato `.xls` antigo.

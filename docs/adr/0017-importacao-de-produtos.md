# 0017 — Criação de produtos em lote (e importação por planilha)

**Status:** aceita (backend e desktop implementados)

## Contexto
O brief previa a importação de produtos por CSV/XLSX (até 2.000 linhas, validação total antes de gravar, relatório de erros para baixar) e perguntava se haveria carga inicial dos dados do papel. A importação é o caminho dessa carga: clientes e produtos nascem no cadastro, e o estoque inicial entra como movimentação.

## Decisão
A tela é de **criação em lote**: uma grade com um produto por linha, preenchida digitando, colando do Excel ou trazendo uma planilha. A planilha é um atalho para preencher, não a operação.

- `POST /api/produtos/importacao/leitura` lê o arquivo (base64, como a importação de OFX) e devolve as linhas como texto, por coluna, sem julgar os valores.
- `POST /api/produtos/importacao` recebe as linhas, com `apenasValidar` e `criarCadastros`, e devolve erros, avisos, cadastros novos e o id do produto criado em cada linha.
- `GET /api/produtos/importacao/opcoes` devolve as colunas aceitas, as grades com os tamanhos e os nomes já cadastrados.

**A validação é a do cadastro**: cada linha passa pelo mesmo validador e pelo mesmo `IProdutoService.CriarAsync` que o formulário usa, dentro de **uma transação** que só é confirmada se **todas** as linhas valem e não se pediu só validar; com qualquer erro (ou só conferindo), a transação é desfeita, inclusive o que foi criado pelo caminho.

### Campos declarados no pedido
As colunas saem das anotações do `ProdutoRequest` (`[Importavel]`, `[ImportavelPorTamanho]`, `[LigadoQuandoHouver]`, `[ForaDaImportacao]`): leitura, conferência, modelo em Excel e tela usam essa lista. Um teste falha se um campo do pedido não disser se entra. Texto, número, sim/não e cadastro pelo nome funcionam sem código novo; um cadastro novo é uma linha em `FontesDeCadastro`; outro tipo de dado exige ensiná-lo em `ValoresDaPlanilha`. O texto da regra de cada campo é escrito à mão na anotação.

### Arquivo
- **CSV** (`;`, `,` ou tabulação; UTF-8 ou Windows-1252, que é o que o Excel em português salva) e **XLSX** (a primeira aba; texto e números). O leitor é próprio (`LeitorDePlanilha`, sem dependência nova): o XLSX é lido do zip com leitor de XML sem DTD e com limite de tamanho.
- Até **5 MB** e **2.000 linhas de produto**. Acima disso, 400 com o motivo (divida em mais de um arquivo).
- Arquivo que não se consegue ler (formato, aspas abertas, cabeçalho sem as colunas obrigatórias, coluna repetida ou desconhecida) é 400; **erro de linha** vai no corpo (200), com linha e coluna.

### Colunas
Os nomes se leem sem acento, sem diferenciar maiúsculas e com `_` no lugar de espaço ("Preço Varejo" = `preco_varejo`). O acento sai por um mapa fixo, não por `Normalize`: o container do servidor (Alpine) roda o .NET sem ICU, onde a normalização não decompõe nada.
- **Obrigatórias:** `nome`, `marca`, `grade`, `preco_varejo`, `preco_atacado`.
- **Opcionais:** `referencia` (vazia gera a automática, `REF-00001`...), `categoria`, `colecao`, `composicao`, `fechado` (sim ou não), `custo`, `selos` (separados por `;`) e, por tamanho da grade, `estoque_<tamanho>` (vira estoque inicial), `preco_varejo_<tamanho>` e `preco_atacado_<tamanho>` (ligam o preço por tamanho).
- Dinheiro à brasileira (`1.234,50`) ou com ponto decimal (`12.5`), de 0 a 999.999,99 e até 2 casas.

### Regras
- **Só cria produtos novos:** referência que já existe (no banco ou repetida nas linhas) é erro; não há atualização em massa.
- **Marca, categoria, coleção, composição e selo que não existem são criados** (pelo nome), se a opção estiver marcada, e contados no resultado; os desativados são erro. A **grade tem de existir** (precisa dos tamanhos).
- **Subcategoria** se escreve com `>` (`Adulto>Inverno>Curto`): só os níveis que faltam são criados. Um nome sozinho acha a raiz de mesmo nome ou a única categoria com ele; havendo duas, é preciso o caminho.
- Valor num tamanho que a grade não tem (estoque maior que zero ou preço) é erro.
- Cada problema traz a linha e a coluna, de **todas** as linhas, para corrigir de uma vez.

### Fotos
A planilha não leva imagem nem caminho: a célula do Excel não comporta a foto e um caminho não vale em outro computador. As fotos entram na grade, na linha do produto, ou várias de uma vez, distribuídas pelo nome do arquivo (referência ou nome do produto; `_2`, `_3` para as seguintes). São reduzidas no desktop e enviadas depois que os produtos são criados, pelo mesmo endpoint do cadastro; uma foto que falhe não desfaz a criação.

### Desktop
Estoque › Operações › **Criar produtos em lote** (e o botão "Criar em lote" na lista de produtos). A grade confere enquanto se preenche, mostra o erro na célula e só libera **Criar** quando não há nenhum. Estoque e preço por tamanho ficam no detalhe de cada linha.

## Fora de escopo por ora
Importar clientes e fornecedores; guardar rascunho da grade; atualizar produtos que já existem; carga de saldo de produto já cadastrado (isso é movimentação de estoque); formato `.xls` antigo.

# 0010 — Financeiro

**Status:** aceita (fases 1 a 4 e o estorno de baixa implementados)

## Decisão
Módulo `Financeiro` (pasta própria em Domain, Application e Infra/Services, ADR 0006). Cliente, Fornecedor e Revendedor já existem em `Pessoas` e não mudam; o financeiro só lê deles.

### Cadastros de apoio
- **Banco:** a lista de bancos do Brasil (código COMPE, ISPB e nome), pronta e igual para todas as empresas (ver "Como ficou a fase 1").
- **ContaBancaria:** banco, agência, conta, apelido, saldo inicial, ativa. A conta **Caixa** guarda o dinheiro físico.
- **Meio de pagamento** é **cadastro da empresa, com lista**: ela cria quantos precisar ("Dinheiro", "PIX Itaú", "Crédito Stone", "Crédito Cielo", "Vale-presente"). Cada meio tem um **tipo fiscal** (lista fechada, na classificação da NF-e; ver abaixo) e os parâmetros de como o dinheiro chega: se **aceita parcelas** (só crédito e boleto; dinheiro, PIX, débito e os demais são sempre à vista, e a venda nem mostra as parcelas), **quem paga a taxa** (empresa ou cliente; o efeito na venda e na nota fica para Vendas), se **aguarda conciliação** com o banco, **em que conta cai**, em **quantos dias úteis** e, se parcela, se cai **tudo de uma vez** (antecipado) ou **parcela a parcela**. Tudo é configuração, não regra fixa: hoje a Stone paga em 1 dia útil, mas pode mudar. O nome é único por empresa. A lista vazia oferece **"Criar os meios mais comuns"** (Dinheiro, PIX, Cartão de débito e de crédito, com os padrões de cada tipo), sem duplicar os que já existem.
- **Taxa de cartão** (dentro do meio de cartão): bandeira × parcelas → percentual. Débito tem 1 parcela; crédito vai de 1 (à vista) a 24. A bandeira `Qualquer` vale quando a venda não informa a bandeira ou não há taxa para ela. Só existe linha para o que foi preenchido. A tela é uma matriz (linhas: parcelas; colunas: bandeiras), com atalhos para copiar e preencher colunas. Como cada meio é de um tipo só, débito e crédito são meios separados, cada um com a sua tabela, e duas operadoras são dois meios. Não há cadastro de maquininha.
- **Método de pagamento (fiscal):** lista fixa no código, na classificação da NF-e (`tPag`: dinheiro 01, crédito 03, débito 04, boleto 15, PIX 17, transferência 18, outros 99). É o que a nota lê: cada meio da empresa tem exatamente um. Define o comportamento por tipo (parcelas, tabela de taxas, recebimento imediato) e os padrões de um meio novo.
- **Bandeira:** lista fixa, na classificação da NF-e (`tBand`: Visa 01, Mastercard 02, Amex 03, Sorocred 04, Diners 05, Elo 06, Hipercard 07, Aura 08, Cabal 09, outras 99), mais `Qualquer`.
- **Na venda não há "forma de pagamento" cadastrada:** o vendedor escolhe o meio (e, no cartão, débito/crédito), as **parcelas que o cliente combinou** e, se quiser, a bandeira. As parcelas da venda é que vão para a nota; o recebimento (um título só, se a operadora antecipa) é outro assunto e nunca se usa para reconstruir as parcelas da venda.
- **Condição de pagamento** (30/60/90 dias) é cadastro de **Compras**, não do Financeiro: só vale para compra de fornecedor. Guarda o nº de parcelas e o intervalo entre vencimentos. A venda não a usa.
- **CategoriaFinanceira:** receita ou despesa, **em árvore** (ex.: Despesas › Pessoal › Salários), com a mesma lógica da categoria de produto: as duas herdam de `CategoriaEmArvore` (entidade), usam o mesmo serviço, controller e árvore em memória (ciclo, profundidade máxima de 8 níveis, nome único entre irmãs, caminho) e, no desktop, a mesma lista, seletor e "Nova subcategoria", em `app/categorias`. Cada uma tem a sua tabela. A **natureza é da raiz**: a subcategoria tem a da categoria de cima, e mudar a da raiz (ou mover uma categoria para dentro de outra) muda a de tudo que está abaixo. Sem plano de contas.

### Títulos (polimorfismo, como `Pessoa`)
Base abstrata `Titulo` (não vira tabela) com a lógica comum: parcela, vencimento, valor, status (`Aberto`, `Parcial`, `Quitado`, `Cancelado`), saldo e cancelamento. "Atrasado" é calculado pelo vencimento, não gravado. Dois filhos, cada um com sua tabela e numeração (CR / CP):
- **ContaReceber:** cliente ou revendedor, e os campos de cartão (bruto, taxa, líquido previsto, bandeira, cópia da taxa e do prazo usados no dia).
- **ContaPagar:** fornecedor (opcional: aluguel e luz não têm), categoria.

**Baixa** segue o mesmo desenho: base com `BaixaDeReceber` e `BaixaDePagar`. Parcial ou total; guarda data, valor, juros, multa, desconto, conta e método.

Regras: valores em centavos, resto da divisão na última parcela; prazo em dias úteis sem calendário de feriados; parcelas seguintes mensais com ajuste de fim de semana; a taxa e o prazo são copiados para o título na criação, então mudar a configuração não altera o passado. Origem do título (venda, ficha, compra, manual) fica em tipo + id; Vendas ainda não existe, então o financeiro expõe um serviço de geração de recebíveis que a venda chama depois.

### Extrato e conciliação
- **LançamentoDeConta:** histórico imutável por conta (como `MovimentacaoEstoque`). Toda baixa, transferência entre contas e ajuste gera um lançamento; o saldo da conta sai daqui.
- **Conciliação por OFX:** `ExtratoImportado` (arquivo, conta, período) e `TransacaoBancaria`, com chave única `conta + FITID` por empresa. Um crédito do banco se liga a **vários** recebíveis (a Stone deposita um valor por dia). O sistema sugere os recebíveis da maquininha que vencem no dia e cuja soma do líquido previsto bate com o crédito; sobra ou falta vira ajuste de taxa explícito. Baixa em transação serializável contra concorrência.

### Registros e consultas
Registros: conta a receber e a pagar (com parcelamento), baixa, cancelamento, transferência, importação de OFX e conciliação. Consultas: listas de receber e pagar com filtros e totalizadores (aberto, vencido, a vencer, quitado), extrato por conta, agenda de recebimento do cartão por dia e maquininha, fluxo de caixa projetado e posição financeira no cadastro da pessoa.

### Como ficou a fase 1
- **(Superado pelo ADR 0011: a lista de bancos agora vem de um JSON no servidor, renovado pelo job "Consultar bancos"; a tabela `bancos` não existe mais.)** Antes, **Banco era tabela global e só de leitura**, sem `empresa_id` nem RLS: a lista (463 instituições com código de compensação, da lista pública do Banco Central, via BrasilAPI) é a mesma para todas, então não se copia por empresa nem se cadastra à mão. Vem na migration, e a API só lê (`GET /api/bancos`); a role da aplicação perde INSERT/UPDATE/DELETE nela. Itens sem código COMPE (infraestrutura da B3) ficaram de fora. Para atualizar a lista, nova migration. A conta bancária de cada empresa aponta para o banco.
- **Maquininha saiu**, e a bandeira entrou na taxa: a taxa de cartão muda com a bandeira, as parcelas e débito/crédito, então a tabela é por esses eixos e não por aparelho. Mais de uma operadora é mais de um meio de pagamento.
- **Método de pagamento** existe só como enum no domínio (`MetodoDePagamento`); ainda não há tela nem uso, porque quem o escolhe é o título (fase 2).
- Banco (só leitura) tem serviço próprio; conta bancária, meio de pagamento (que grava as taxas junto) e condição de pagamento (esta em Compras) herdam de `CadastroComNome` e usam o mesmo serviço e controller base, com ganchos para os campos próprios.

### Como ficou a fase 2 (backend)
- **Títulos** como no desenho: `Titulo` (base abstrata) com `ContaReceber` e `ContaPagar`, uma tabela e uma numeração (CR/CP) para cada. Saldo, baixa e cancelamento ficam na entidade; "atrasado" é calculado. Um parcelamento são vários títulos, um por parcela. As regras de parcelas (centavos, resto na última; mensais com ajuste de fim de semana; condição 30/60/90) e de dias úteis são funções puras em `Domain/Financeiro`.
- **Receber:** cliente **ou** revendedor (o banco recusa os dois ou nenhum). O meio dá o prazo (dias úteis) e, no cartão, a taxa por bandeira × parcelas, copiada no título junto com o líquido previsto. Cartão de crédito com `TudoJunto` vira **um título só** (a operadora antecipa), com a taxa das parcelas combinadas; com `ParcelaAParcela`, um por mês.
- **Pagar:** fornecedor opcional, categoria obrigatória e, se quiser, a condição de pagamento de Compras. A categoria precisa ter a natureza do título (receita para receber, despesa para pagar).
- **Baixa:** `BaixaDeReceber` e `BaixaDePagar`, parcial ou total, com juros, multa e desconto (só mexem no dinheiro que se move, não no saldo do título) e, no recebimento, a taxa retida pela operadora (vazia, usa a copiada no título). A baixa e o lançamento no extrato saem na mesma gravação. Duas baixas ao mesmo tempo no mesmo título: a segunda recebe 409.
- **Cancelamento** só de título aberto e sem baixa. Baixa lançada errada se **estorna** (ver "Estorno de baixa").
- **Extrato:** `LancamentoDeConta` imutável, com valor de sinal. O saldo da conta é o inicial mais a soma dos lançamentos (nada de saldo gravado para disputar). Transferência gera dois lançamentos ligados; ajuste exige motivo. API: `/api/contas-a-receber`, `/api/contas-a-pagar` (listar com filtros de status, situação, período e pessoa; lançar; baixar; cancelar) e `/api/extrato` (lançamentos, saldos, transferências, ajustes).
- O "hoje" do atraso usa o fuso do servidor.

### Como ficou a fase 2 (desktop)
Pasta `features/financeiro/{titulos,extrato}`, módulo Financeiro: **Operações** › Contas a receber e Contas a pagar; **Registros** › Saldo das contas e Extrato das contas.
- **Listas de títulos** (uma tela para os dois lados): filtros de situação, vencimento (período), status e categoria; ações Receber/Pagar (baixa) e Cancelar. O "+" abre o diálogo de lançamento, não uma aba, porque é uma operação curta; a grade ganhou `recarregarRef` para se atualizar depois do diálogo.
- **Lançar:** a conta a receber escolhe cliente ou revendedor e só pergunta as parcelas se o meio aceita parcelar (a bandeira, se for cartão); sem data, o vencimento sai do prazo do meio. A conta a pagar tem fornecedor opcional, categoria de despesa obrigatória e, no lugar de parcelas e vencimento, a condição de pagamento de Compras.
- **Baixar:** mostra as baixas já feitas e, antes de confirmar, quanto entra ou sai da conta (valor + juros + multa − desconto − taxa; no cartão, a taxa copiada no título é a estimativa).
- **Saldo das contas:** um cartão por conta, a soma das ativas e os atalhos Transferir e Ajustar. O extrato é só consulta.
- As listas de pessoas e de condições vêm direto da API (`titulos/api.ts`): o financeiro não importa de Pessoas nem de Compras. O filtro de período da grade (`coluna:de..ate`) vale em `vencimento` (títulos) e `data` (extrato).

### Estorno de baixa
`POST .../{id}/baixas/{baixaId}/estornar` (motivo obrigatório, data opcional, padrão hoje). A baixa **não é apagada**: ganha `EstornadaEm` e `MotivoDoEstorno`, o título volta a dever o valor (`DesfazerAbatimento`: aberto se não sobrou baixa, parcial se sobrou) e o extrato da conta ganha um lançamento do tipo `Estorno` com o valor contrário ao da baixa, na mesma conta. Baixa já estornada não se estorna de novo (409); título cancelado não aceita. No desktop, cada baixa da janela de receber/pagar tem "Estornar", que pede o motivo; a estornada aparece riscada com a data.

### Como ficou a fase 3 (consultas)
- **Totais das listas:** `GET /api/contas-a-receber/totais` e `/api/contas-a-pagar/totais`, com a mesma busca e os mesmos filtros da lista (`ListagemExtensoes.Filtrar`): em aberto (saldo de aberto e parcial), vencido, a vencer e quitado (valor baixado dos quitados). O desktop mostra os quatro acima da lista e os recarrega junto com ela.
- **Fluxo de caixa projetado:** `GET /api/financeiro/fluxo-de-caixa?de&ate` (padrão: hoje a 30 dias; no máximo 366 dias). Dia a dia, o que vence a receber e a pagar e o saldo acumulado a partir do saldo de hoje das contas **ativas**; o que já venceu antes do início vem à parte (atrasado a receber e a pagar), sem cair em nenhum dia.
- **Agenda do cartão:** `GET /api/financeiro/agenda-do-cartao?de&ate`: títulos em aberto de meios de cartão, por dia e meio, com bruto, taxa e líquido previsto (proporcional ao que ainda está aberto). Não há "maquininha" (ver fase 1): o eixo é o meio de pagamento, que é uma operadora.
- **Posição financeira:** `GET /api/financeiro/posicao/{pessoaId}`: a receber em aberto e vencido e o já recebido (cliente ou revendedor), e a pagar em aberto e vencido e o já pago (fornecedor). Aparece no cadastro da pessoa, numa seção só de leitura.
- Desktop: Financeiro › Registros › **Fluxo de caixa** e **Agenda do cartão** (período de/até; o motivo da recusa do período sai como toast).

### Como ficou a fase 4 (OFX e conciliação)
- **Importar:** `POST /api/conciliacao/extratos` recebe o arquivo OFX em base64 (a codificação vem no cabeçalho: Latin-1 `CHARSET:1252` ou UTF-8) e uma conta **corrente** (o caixa não tem extrato). O leitor (`OfxLeitor`, função pura em `Domain/Financeiro`) entende o formato antigo (SGML, sem tags de fechamento) e o XML. Grava `ExtratoImportado` (arquivo, período, quantos eram novos e quantos repetidos) e uma `TransacaoBancaria` por lançamento, com chave única **conta + FITID** por empresa: importar o mesmo arquivo de novo não duplica.
- **Conciliar:** um crédito liga-se a **vários** recebíveis (a operadora deposita um valor por dia); um débito, a contas a pagar. `GET .../transacoes/{id}/sugestoes` procura os grupos de títulos cuja soma do líquido previsto bate com o valor (um título; os do mesmo meio e vencimento; os do mesmo meio acumulados do mais antigo ao mais novo), com tolerância de centavos e, depois, de até 5%. `GET .../candidatos` lista os títulos em aberto para marcar à mão. `POST .../conciliar` baixa os títulos **inteiros** de uma vez: o que se movimenta soma **exatamente** o valor do banco (repartido em centavos, proporcional ao esperado, resto no último); se o banco pagou menos, a diferença é a **taxa** (no receber) ou o **desconto** (no pagar), e se pagou mais, é **juros**. O resultado devolve esse ajuste. Transação **serializável**; duas pessoas conciliando o mesmo lançamento: a segunda recebe 409.
- **Ignorar/reabrir:** o lançamento que não é da empresa ou já foi lançado à mão fica "Ignorada", com motivo, e pode ser reaberto.
- **Ficou de fora:** desfazer uma conciliação (hoje se estornam as baixas pelo título e o lançamento continua "Conciliada"), conciliar com uma baixa que já existia e importar de mais de uma conta no mesmo arquivo.
- Desktop: Financeiro › Registros › **Conciliação bancária** (abre mostrando os pendentes; "+" importa o OFX; ações Conciliar, Ignorar e Reabrir). Tabelas novas com `empresa_id` e RLS: `extratos_importados`, `transacoes_bancarias`, `conciliacoes_de_baixa`.

### Melhorias depois das quatro fases
- **Resultado por categoria** (relatório): `GET /api/financeiro/resultado-por-categoria?de&ate` (padrão: do começo do mês até hoje), pelo regime de **caixa**: baixas de pé (não estornadas), na data da baixa, por categoria do título (com o caminho na árvore; "Sem categoria" se não tem). Receita e despesa contam o que se moveu (valor + juros + multa - desconto); a **taxa** das operadoras vem à parte, e o resultado é receitas menos taxas menos despesas. Fica em Relatórios, no módulo.
- **Contas recorrentes:** cadastro (`ContaRecorrente`, com nome único por empresa) da despesa mensal: valor, dia do vencimento (31 vira o último dia em mês curto), categoria de **despesa**, fornecedor opcional, mês de início e de fim. `POST /api/contas-recorrentes/gerar?ate` cria as contas a pagar dos meses que ainda não saíram até o mês pedido (padrão: o de hoje; no máximo 12 meses à frente; no máximo 24 meses por conta numa rodada). Cada título sai com origem `ContaRecorrente` + id (`IContaPagarService.CriarDeOrigemAsync`), e o marco `UltimaCompetencia` só avança depois que o título foi gravado: rodar de novo ou depois de uma falha não duplica nem pula mês. A geração é **sob demanda** (Operações › Gerar contas recorrentes); um job diário fica para depois.
- **"Hoje" de Brasília:** `RelogioDoBrasil` (um `TimeProvider` com o fuso America/Sao_Paulo) é o relógio do sistema; o atraso, o fluxo de caixa e as gerações usam o dia de Brasília, não o do servidor (em nuvem, UTC viraria o dia às 21h).

### Substituição financeira
Trocar títulos a receber por outros, sem mexer no caixa. Nasceu de um problema: o crédito em 2x com a operadora antecipando virava **um título só** e o cliente deixava de ter as 2 parcelas que combinou.
- **Operadora** (Stone, Cielo...) é cadastro da empresa (`CadastroComNome`, em Financeiro › Cadastros) e o **meio de cartão** aponta para uma (`MeioDePagamento.OperadoraId`, opcional). `ContaReceber.OperadoraId` é um terceiro devedor possível: o título deve ser de **um** cliente, **um** revendedor ou **uma** operadora (constraint do banco), ou de ninguém (consumidor final de documento).
- **Substituição** (`Substituicao`, numeração `SUB-`): data, se é automática, valor que saiu (soma dos saldos), valor que entrou e a **diferença** (juros se positiva, desconto se negativa). Os títulos trocados ganham o status **`Substituido`** e apontam para ela (`SubstituicaoId`); os novos apontam para a que os gerou (`SubstituicaoDeOrigemId`). Não há baixa nem lançamento no extrato. O título substituído não entra nos totais em aberto, nem na agenda do cartão, nem na conciliação; não recebe baixa, não se cancela e não se estorna.
- **Automática (cartão):** crédito de meio com operadora, recebimento `TudoJunto` e **mais de 1 parcela**: o cliente fica com as parcelas que combinou (mensais, já `Substituido`) e a operadora com **um título** (valor bruto, taxa e líquido previsto, vencimento do prazo do meio). À vista continua um título só. A venda e a encomenda mostram só o título da operadora (as parcelas do cliente são assunto do financeiro). Cancelar o documento cancela tudo, inclusive as parcelas substituídas.
- **Manual:** `POST /api/contas-a-receber/substituicoes` com os títulos (abertos ou parciais, da mesma pessoa), os novos (valor e vencimento) e, se quiser, a operadora que passa a dever. A soma dos novos pode diferir do saldo (a diferença é registrada). Os novos herdam origem e categoria quando os substituídos têm a mesma. No desktop: marcar os títulos em Contas a receber › "Substituir por outros".
- **Fica de fora:** desfazer uma substituição, substituição no lado a pagar e título parcialmente baixado voltar ao estado anterior (o saldo é o que passa; o já baixado fica como está).

### Fases
1. Cadastros de apoio. 2. Títulos, baixas e extrato. 3. Consultas. 4. Importação de OFX e conciliação. (As quatro estão feitas.)

## Fora de escopo por ora
Crédito do cliente, comissão do revendedor (é das Fichas), plano de contas completo e centro de custo, calendário de feriados, antecipação de recebíveis fora da configuração da taxa.

## Em aberto
- Compra a prazo de fornecedor (30/60/90) está dentro; venda a prazo para cliente/revendedor por boleto ainda não foi pedida, mas o modelo de forma já comporta.

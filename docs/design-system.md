# Design system e padrões de UX (desktop)

Código em `desktop/src/renderer/src`. A tela-modelo (`features/hub/ExemploPadroes.tsx`, só em desenvolvimento, menu "Padrões (exemplo)") mostra tudo funcionando junto. **Todo módulo novo usa estes componentes; não crie variações.**

## Tokens e tema

- Cores só por token (`bg-cartao`, `text-suave`, `border-borda-forte`, `text-perigo`...), definidos em `styles/global.css` para tema claro e escuro. Nenhum componente usa hex, `rgb()` ou cor da paleta do Tailwind (`bg-red-500`): um teste falha se isso acontecer.
- O contraste de cada par de tokens é testado nos dois temas (texto ≥ 4,5:1; borda de campo e foco ≥ 3:1). Ao mudar uma cor, rode `npm test`.
- Tema: Sistema (padrão), Claro ou Escuro, no cabeçalho. Fica guardado neste computador.
- Foco sempre visível (anel `--foco`); respeita "reduzir movimento" do sistema.

## Layout e teclado

- `Layout`: empresa ativa sempre visível, usuário, troca de empresa, menu de módulos, "Pular para o conteúdo".
- Estrutura: ao fundo o **cenário** (`Cenario`: uma única luz larga e suave na cor do módulo aberto, sem outras cores. Nada de formas, desenhos ou enfeites: o pedido é suavidade), e, de ponta a ponta sobre ele, a **superfície de vidro** (`.vidro-janela`), sem margem, que contém tudo: o topo e, embaixo dele, a **barra de módulos** (`BarraDeModulos`, coluna à esquerda: o Início é só a casinha (a luz atrás da tela de Início usa a cor da empresa), a engrenagem das configurações fica presa no pé, e o botão de painel do topo a expande para mostrar os nomes) ao lado do conteúdo. No topo: o botão de painel (que expande e recolhe a barra, sem moldura) e a empresa com a logo ao lado à esquerda; a busca no meio; e, à direita, telas em andamento, WhatsApp e a conta com a saudação (o menu da conta traz a versão do app). A coruja e o nome ClezarERP não ficam mais no topo. No macOS os botões da janela ficam no começo desse topo (`trafficLightPosition` em `main/index.ts`). A escala da interface é o `font-size` do `html` (14px).
- Menu de módulos: só ícones (o nome vai na dica e no rótulo acessível), neutros; o módulo aberto é um círculo preenchido na cor dele, e os outros ganham a cor ao passar o mouse. Sem altura, a coluna rola. O botão do WhatsApp fica no topo, com o fundo verde quando a tela está aberta. Na caixa de entrada, cada coluna é um painel próprio (`.painel-de-conversa`), com balões arredondados (os enviados na cor do WhatsApp) e o envio numa pílula; as três colunas se redimensionam pelos divisores (`Divisor` em `shared/ui`), e a largura fica lembrada no computador. Cabeçalhos de tabela usam `cartao`. Seções de formulário e abas internas levam ícone na cor do módulo. Botões de criar ou cadastrar (atalhos do Início, painel do WhatsApp, menu do calendário) levam ícone e a cor do módulo onde o registro mora. Fiscal vem antes de Relatórios.

## Vidro e animações

- Diálogo, gaveta e avisos têm cantos largos; o fundo atrás de diálogo e gaveta é borrado. O foco de um diálogo começa num controle útil (na confirmação, em Cancelar; num formulário, no primeiro campo), com `data-foco-inicial`.

- Telas de entrada (login, servidor, escolha de empresa): `CartaoDeEntrada`, de vidro e dividido, com o conteúdo à esquerda e a coruja da marca num quadro à direita, sobre `NuvensDeSonho`; ela fica sempre acordada. Não use arte abstrata: o desenho tem de ser da marca.

- Superfície de cartão ou painel: classe `vidro` (translúcida, com borda e brilho). Não repita `bg-cartao` + sombra num cartão novo.
- O desfoque é real e mora no `::before` de `.vidro` (painéis) e `.vidro-faixa` (topo e barra lateral). Nunca ponha `backdrop-filter` no próprio elemento nem em ancestral de conteúdo: quebraria o `position: fixed` dos menus de ações. Telas de trabalho (formulário, passos) são lisas e opacas, numa cor só; barra, painel lateral e rodapé delas levam `superficie-de-trabalho`.
- Telas de lançamento (`TelaDeLancamento`: venda, encomenda, ficha): sem passos nem abas: o que se preenche à esquerda e, no painel lateral (com ícones), o resumo, os pagamentos (`PagamentosDaVenda compacto`) e o botão Imprimir no fim; campo com ícone dentro (`icone` em `Campo` e em `SeletorDeCliente`) que acende ao passar o mouse ou focar, e o passo entra em cascata ao aparecer. Os estilos moram em `.passo-de-lancamento` (global.css) e não valem dentro de tabelas, onde quantidade e preço continuam compactos. Rodapé em pílulas. Os itens do carrinho são cartões (`ItemDoCarrinho`: foto, nome, chips de referência e tamanho, quantidade com − e +, campos extras com `CampoDoItem`, total e remover), e o resumo da direita é um bilhete com o total grande. Foto de produto: `MiniaturaDoProduto` (com ícone quando falta ou não abre).
- Controles base (em todo o app): botão em pílula (`Button`: 44 px, pequeno 32 px), campo (`Input`, `AreaDeTexto`, `Combobox`) de 46 px com cantos largos e a borda na cor do módulo ao passar o mouse, e lista de seleção em painel arredondado com a opção escolhida em realce. Dentro de tabelas o campo volta a 40 px; campos de filtro em pílula (`compacto`) e `data-compacto` ficam como estão.
- Abas internas no formato de pílula: `AbasEmPilula` (o realce desliza até a aba escolhida).
- Menu que abre de um botão: `menu-descendo` (com `menu-da-direita` ou `menu-da-esquerda`) e `useSaida` para a animação de fechar.
- Entradas: `surgir` (um bloco), `cascata` (filhos em sequência), `janela-abrir`; a tela da aba já surge sozinha. Cartão clicável leva `elevar`; todo botão afunda de leve ao ser apertado.
- Animação usa `translate`/`scale`/`opacity` com fill `backwards`. "Reduzir movimento" do sistema desliga tudo.
- Atalhos de teclado (`useAtalho`, em `app/atalhos.tsx`): **por enquanto o único é Ctrl/⌘+K, que abre a busca global.** Os demais (menu, módulos, abas, novo, salvar, cancelar, ajuda) foram removidos de propósito; a infraestrutura continua pronta para quando voltarmos a definir atalhos. O Esc que fecha a busca, a lista de clientes e o menu do usuário é comportamento do componente, não atalho.
- Módulo ainda não desenvolvido aparece desabilitado com o motivo.

## Abas
Cada tela aberta é uma aba (`NavegacaoProvider` em `app/navegacao.tsx`). **A primeira aba é sempre a do módulo atual** (começa no Início): fixa, sem botão de fechar. Trocar de módulo pelo menu lateral (`irParaModulo`) troca a tela dessa aba e mantém as outras abas abertas. Todas ficam montadas, só a ativa aparece: trocar de aba não perde filtros, página da lista nem formulário digitado.
- **Uma aba de cada tipo de tela** (`tipoDaRota` em `app/modulos.ts`). Lista, tela do módulo e cada consulta são um tipo cada; **todas as telas de um registro de um cadastro (novo, consulta e edição, de qualquer registro) são um tipo só**, ex.: `cadastros/clientes#registro`. Abrir outro registro com a aba de registro já aberta **reaproveita a mesma aba**: se houver alterações não salvas, pergunta "Descartar alterações?" (Continuar editando mantém tudo); sem alterações, troca direto. Vale para toda tela nova, sem código extra: qualquer rota abaixo de um item de `app/modulos.ts` (`item.id/...`) é do tipo registro daquele item.
- `abrir(rota)` abre em outra aba só se ainda não houver uma desse tipo; senão usa a que existe.
- `navegar(rota)` troca a tela da própria aba (ex.: salvar e ir para a consulta). Se a rota já estiver aberta em outra aba, esta se fecha e a outra aparece: uma rota por aba.
- Fechar uma aba, ou sair dela, com alterações não salvas pergunta antes (`useBloqueioDeNavegacao`, que `FormularioPadrao` já usa).
- `useTituloDaAba(texto)` dá à aba o nome do registro (ex.: o cliente). Sem isso vale `tituloDaRota` em `app/modulos.ts`; registre o recurso novo em `RECURSOS` lá.
- Sem barra de rolagem: quando as abas não cabem, a roda do mouse sobre a faixa rola de lado (vertical ou horizontal) e a aba ativada ou recém-aberta sempre é trazida para a vista. A aba do módulo fica grudada no começo (sombra na borda quando há abas rolando por baixo) e, se houver abas escondidas no fim, aparece um contador ("+N ›") que leva até elas.
- Não há barra de abas. As telas abertas continuam vivas por baixo (estado preservado), mas a interface mostra só o necessário: um botão de voltar (só o ícone; o nome "Voltar para …" vai na dica) quando a tela foi aberta a partir de outra (`VoltarDoDesvio`; voltar fecha o desvio e pergunta antes se houver alterações não salvas). O botão fica na própria barra ou cabeçalho da tela, **nunca numa faixa à parte**: `DataGrid`, `FormularioPadrao` e `TelaDeLancamento` já o trazem, e tela nova com layout próprio coloca `<VoltarDoDesvio />` ao lado do título e o contador de telas em andamento no topo (só o número; o nome vai na dica), com a lista de telas deixadas de lado (`EmAndamento`). Desvios curtos, como cadastrar um cliente no meio de uma venda, abrem numa `Gaveta` lateral em vez de outra tela.

## Módulos, cores e tela do módulo
Cada módulo (Vendas, Encomendas, Fichas, Compras, Estoque, Financeiro, Fiscal) tem uma cor própria, usada na aba aberta (borda e título), no item do menu, nos botões e no foco dentro dele. Os tokens ficam em `styles/global.css` (`[data-modulo="x"] { --modulo }`, claro e escuro) e o contraste é testado em `tests/tokens.test.ts`. Exceção: em Compras (amarelo) o texto sobre a cor é branco por escolha, abaixo do contraste mínimo. Dentro de `[data-modulo]`, `--primaria` passa a ser a cor do módulo, então os componentes não precisam saber de qual módulo são.

A tela do módulo (`features/hub/Hub.tsx`) abre pelo menu lateral e lista as telas dele em três colunas: **Registros e consultas**, **Operações** (botões grandes) e **Cadastros**, na ordem que cada usuário escolhe no menu da conta (**Ordem das colunas**). Relatórios não aparecem nos módulos, só no menu **Relatórios**, onde ocupam o lugar de Registros e consultas. Relatório novo é uma linha no catálogo `app/relatorios.ts`: ele aparece no menu Relatórios e no **Cadastro de relatórios** (tipos Padrão e, no futuro, Personalizado). Telas novas entram em `app/modulos.ts`, na frente certa do módulo certo (um cadastro de clientes fica em Vendas, fornecedores em Compras, produtos em Estoque, formas de pagamento em Financeiro). Item `disponivel: false` aparece esmaecido com o motivo.

## Grid (`DataGrid`)

Busca em tempo real (uma consulta por pausa), filtros, ordenação (clique no cabeçalho), paginação **no servidor**, colunas configuráveis (mostrar, ocultar, ordem) e visões salvas por grid (`chave`). Você fornece `colunas`, `carregar(params, sinal)` e `idDaLinha`; o servidor recebe `{busca, filtros, ordenar, pagina, tamanho}`. Resposta antiga nunca sobrescreve a nova. Lista vazia, busca sem resultado, carregando e erro (com "Tentar novamente") já vêm prontos. Setas movem entre linhas; Enter ou o clique no espaço livre da linha abre.

## Formulário (`FormularioPadrao`)

Zod (mensagens em português) + react-hook-form. Erros do servidor (400) vão para o campo certo (`errosPorCampo`). Salvar fica indisponível sem alterações, com o motivo; sair com alterações não salvas pergunta antes.

**Layout padrão** (plano e compacto): no alto da tela, sem faixa, o voltar, o título e o estado ("Não salvo" / "Somente leitura"); **as ações ficam no rodapé** preso ao pé da tela (ações extras, **Cancelar** e o botão principal), como nas telas em passos. No meio, o conteúdo em partes `SecaoDoFormulario`, **sem cartões, abas nem recolher**: tudo à vista na ordem de preenchimento, cada parte com ícone e título, e uma linha fina separando da anterior. Detalhes do registro (situação etc.) ficam no painel da direita (`lateral`). Formulário com coluna extra, como as fotos do produto, usa `largo`. Campo obrigatório leva `obrigatorio`, com asterisco vermelho; **valores em reais** usam `CampoValor` (digita-se `100` ou `100,50`; ao entrar no campo o texto fica selecionado, e o formulário guarda centavos inteiros); use `className="sm:grid-cols-6"` e `sm:col-span-*` nos campos para larguras diferentes.
- `rotuloSalvar` dá o texto do botão ("Cadastrar cliente", "Salvar alterações").
- `aoCancelar` define o que Cancelar faz (sair da tela; a navegação pergunta antes se houver alterações). Sem ele, o botão vira "Descartar" e só desfaz as alterações.
- `cabecalho` é o bloco acima das seções (avisos). Como as ações ficam no rodapé, dentro do `<form>`, vale a regra do `Button` abaixo.
- `Button` é `type="button"` por padrão; só o botão de salvar é `submit`. Isso importa porque as ações do rodapé ficam dentro do `<form>`.

### Endereço com CEP e mapa

Em um cadastro com endereço, use os campos CEP, Rua, Número, Complemento, Bairro, Cidade, UF e `latitude`/`longitude` (texto no formulário, número na API; veja `clientes/ClienteFormulario.tsx`).
- **CEP (ViaCEP):** ao completar 8 dígitos, preenche rua, bairro, cidade e UF e leva o foco ao número. Não consulta cadastro que já existe ao abrir; mudar o CEP limpa a posição no mapa.
- **Mapa (OpenStreetMap):** o botão "Localizar no mapa" busca a posição pelo endereço (Nominatim) e mostra o mapa com um alfinete (`MapaDoEndereco`, sem biblioteca: 15 imagens de tile ao redor do ponto). Só consulta quando a pessoa clica, nunca ao digitar.
- **Como é feito com segurança:** o renderer não acessa a internet (CSP `connect-src 'none'`). As consultas passam pelo processo principal (`main/enderecos.ts`), só para `viacep.com.br` e `nominatim.openstreetmap.org`, com os dados validados e cortados, prazo de 8 s e no máximo 1 consulta por segundo ao Nominatim (política de uso). A única origem de fora liberada na CSP é `img-src https://tile.openstreetmap.org`, só para as imagens do mapa.
- **API:** `latitude` e `longitude` são opcionais e vêm juntas (ou nenhuma), com limites de -90 a 90 e de -180 a 180 (validação e constraint no banco).

## Busca global

A pílula "Pesquisar" no meio do topo (ou Ctrl/⌘+K, o único atalho de teclado do app por enquanto) abre a busca de qualquer módulo ou tela do sistema (`BuscaGlobal`, `app/busca.ts`), com a lista logo abaixo. Ela se alimenta sozinha de `app/modulos.ts`: toda tela cadastrada ali já é encontrada, sem acento nem maiúsculas, por título, módulo ou frente ("operacoes", "cadastros vendas"). Telas em breve aparecem esmaecidas e não abrem. Setas escolhem, Enter abre (a tela de um módulo troca de módulo; as demais abrem em outra aba), Esc fecha.

## Ações indisponíveis

`<Button motivoDesabilitado="...">`: continua visível e focável (`aria-disabled`), não dispara e explica o motivo em tooltip, lido por leitores de tela. Nunca esconda uma ação do fluxo; desabilite e explique. 

## Entradas especializadas

- `CampoMoeda`: digitar `1234` vira `R$ 12,34`; guarda e devolve **centavos inteiros** (`centavosParaDecimal` para enviar ao servidor).
- `CampoQuantidadePorTamanho`: só dígitos, sem setas; Enter avança ao próximo tamanho habilitado e, no último, conclui. Base do lançamento de venda, ficha e encomenda.

## Estados e avisos

`EstadoVazio`, `EstadoErro` (rede, sessão expirada, sem permissão, não encontrado, conflito, validação, servidor com código de rastreio, via `classificarResposta`), `Carregando` e avisos (`useNotificar`: erro interrompe leitores de tela, os demais esperam). Confirmações: `useConfirmar()`.

**Padrão: pouco texto de apoio.** Texto explicativo fixo na tela só quando todo mundo precisa dele. Se ajuda uma vez ou só quem tem dúvida, vira um **"i" com tooltip** (`DicaDeAjuda`; em campo, a prop `ajuda` já faz isso, ao lado do rótulo). Se é óbvio ("as fotos sobem quando você cadastrar"), **não se escreve**. O rótulo bem escolhido substitui a maioria dos textos de apoio. Explicação não vai entre parênteses no rótulo nem em parágrafo embaixo do título: vai na `ajuda` (`CampoTexto`, `Campo`, `SeletorDeCliente`) ou num `DicaDeAjuda` ao lado do título; no rótulo ficam só "(opcional)" e a unidade. Continuam à vista os avisos antes de ação destrutiva e as mensagens de lista vazia.

**Campo sem placeholder.** Nada de exemplo, instrução, "Selecione", "0" ou "Carregando..." dentro do campo: quem identifica o campo é o rótulo visível (em busca, o ícone de lupa, com `aria-label`). Exceção só em caso extremo e único, registrada com o porquê em `tests/placeholders.test.ts`, que falha para qualquer outro uso.

**Padrão: aviso ao usuário é toast.** Quando o sistema barra ou corrige algo na hora (um tamanho repetido que não entra, um registro que não pôde ser alterado, uma ação concluída), o aviso aparece como **toast** (`useNotificar`), com o tipo certo: `aviso` para "isto não foi aceito, e por quê", `erro` para falha, `sucesso` para o que deu certo, `info` para o resto. Não se escreve mensagem solta em vermelho no meio do formulário para isso. **Validação também é toast**: o `FormularioPadrao` avisa cada mensagem de validação (do campo, de itens de lista, do servidor) como toast `erro`, uma vez, e o campo só fica marcado em vermelho, sem mensagem embaixo dele. O mesmo aviso não se repete na tela (o toast novo toma o lugar do anterior). O que fica **na tela** é só o estado de erro de uma carga inteira (`EstadoErro`). Exemplo: "O tamanho P já existe nesta grade." (`EditorDeTamanhos`).

## Listagens (contrato comum)

Toda listagem do backend usa os mesmos parâmetros de query:
`?busca=ana&filtro=tipo:atacado&filtro=ativo:true&ordenar=nome:desc&pagina=2&tamanho=25`.

**Ordenação por várias colunas:** `ordenar=cidade:asc,nome:desc`, da mais para a menos importante (a segunda só desempata a primeira). Até 4 colunas; coluna repetida, fora do mapa ou mais de 4 viram **400**. Uma coluna só continua valendo.

**Backend** (`ClezarERP.Infra.Listagem`): declare o que o endpoint aceita em um `MapaDeListagem<T>` (colunas de ordenação, filtros, campos da busca e uma chave de desempate) e chame `consulta.ListarAsync(mapa, parametros, projecao, ct)`.

```csharp
private static readonly MapaDeListagem<Cliente> Mapa = new MapaDeListagem<Cliente>(c => c.Id)
    .Busca(c => c.Nome, c => c.Telefone)
    .Ordenavel("nome", c => c.Nome, padrao: true)
    .FiltroTexto("nome", c => c.Nome)
    .FiltroIgual("ativo", c => c.Ativo, t => bool.TryParse(t, out var v) ? (true, v) : (false, false));
```

- Coluna de ordenação ou de filtro fora do mapa vira **400**, nunca SQL. Tamanho de página: 1 a 100.
- A busca ignora maiúsculas e acentos (extensão `unaccent` do Postgres) e trata `%` e `_` como texto. Várias palavras: cada uma precisa aparecer em algum campo.
- A ordem tem desempate fixo, então paginar não repete nem perde linhas.
- No controller: `[FromQuery] ListagemQuery consulta` e `consulta.ParaParametros()`.

**Desktop:** `carregarDoServidor((query) => clienteApi().GET("/api/...", { params: { query } }))` devolve o `carregar` do `DataGrid`. Os `id` das colunas da grid precisam ser os nomes que o servidor publicou. Erros HTTP viram o estado de erro padrão.

## Telas de listagem: cadastro e consulta (`TelaDeListagem`)

Toda listagem do sistema é **um componente só**, `app/TelaDeListagem.tsx`. Uma tela nova (Produtos, Fornecedores, Consultar vendas...) é só configuração, sem copiar a tela de Clientes:

```tsx
<TelaDeListagem
  nome="Produtos"                                   // título acessível e chave das visões salvas
  colunas={COLUNAS}                                 // cada coluna declara sua ordenação e seu filtro
  carregar={carregarProdutos}                       // carregarDoServidor(...) ou o que for
  idDaLinha={(p) => p.id}
  rotaDaLinha={(p) => `estoque/produtos/${p.id}`}   // duplo clique / Enter abre em outra aba
  novo={{ rotulo: "Novo produto", rota: "estoque/produtos/novo" }}   // botão +
  filtrosIniciais={{ ativo: "true" }}
/>
```

- **Cadastro** = com `novo` (botão +). **Consulta** = sem `novo`: quem cria o registro é uma operação ("Nova venda"), não a lista.
- **Filtros** (`filtro` de cada coluna): `selecao` (lista fechada); `periodo` (duas datas, enviado como `coluna=de..ate`, cada ponta opcional); `alternancia` (botões que ligam e desligam um valor, como "Atrasadas" e "Próximas do prazo"; `tom` pinta de alerta ou perigo).
- **Células prontas:** `Selo` (situação: neutro, sucesso, alerta, perigo ou destaque na cor do módulo; sempre com texto). Há também `AcoesDaLinha` + `AcaoDaLinha` (ícones da linha). **Duas colunas ficam presas à esquerda da tela** quando a tabela rola na horizontal, justas ao ícone: a primeira só com os **três pontos** (menu com visualizar, duplicar e inativar/reativar) e a segunda com a ação principal, o ícone de **abrir**. **Clicar no espaço livre da linha também abre o registro** (e Enter); clicar no texto de uma célula não abre, para dar para selecionar e copiar. A sobra de largura vai para uma coluna invisível no fim, então as fixas nunca se esticam. Barra e tabela ficam num painel só (`.painel-da-grade`). **Nada muda de lugar enquanto se usa a lista**: a barra é uma linha só, com o voltar, o **+** na cor do módulo (e os botões da tela), a busca de 15rem (a única; não há filtro de texto por coluna), o filtro principal em pílulas (`emPilulas`, um por lista; situação usa `filtroDeSituacao`: "Ativos · Inativos · Todos"), o botão **Filtros** (os demais, num painel por cima da tabela; aplicados viram só um número no botão) depois dele as **ações sobre linhas marcadas** (sempre no lugar, apagadas enquanto nada está marcado) e, à direita, os ícones **Σ** (recolhe e expande os totais, só nas listas que os têm: `estatisticas`), atualizar, agrupar, visualizações e colunas. A contagem das marcadas fica no rodapé, no lugar da contagem de itens. Não se criam faixas que empurrem a tabela, etiquetas de filtro nem barras flutuantes. A tabela vai **sem linhas riscando**: cabeçalho em caixa alta, linhas altas que se destacam arredondadas e entram em sequência. Em cadastro de pessoa, o nome vem com `Avatar`; situação vai em `Selo`. O botão direito na linha abre o mesmo menu. Moeda: `formatarCentavos`; data: `formatarData`.
- A tela fica por conta do componente: busca, filtros, visões salvas, colunas, ordenação e paginação no servidor, estados de carregando, erro e vazio.
- Veja uma consulta completa em "Padrões (exemplo)" (menu, só em desenvolvimento).
- **Uma coluna só ordena se os dois lados concordarem:** a coluna declara `ordenavel: true` na tela **e** o endpoint a publica com `.Ordenavel("id", ...)` no `MapaDeListagem` (o `id` da coluna é o nome publicado). Nos cadastros, publique todas as colunas visíveis.
- **Ordenação (cabeçalho da grid):** clique ordena pela coluna (crescente); **o segundo clique inverte** (decrescente); o terceiro tira a ordenação. **Shift+clique soma a coluna** às que já estão ordenando (a nova é a menos importante); Shift+clique de novo nela inverte e depois remove só ela. Com mais de uma coluna, cada cabeçalho mostra o número da posição. Clique simples em outra coluna recomeça só com ela. Máximo de 4 colunas, como no servidor. Visões salvas guardam a ordenação; as antigas (uma coluna só) são convertidas.
- **Ordenação (cabeçalho da grid):** clique ordena pela coluna (crescente); **o segundo clique inverte** (decrescente); o terceiro tira a ordenação. **Shift+clique soma a coluna** às que já estão ordenando (a nova é a menos importante); Shift+clique de novo nela inverte e depois remove só ela. Com mais de uma coluna, cada cabeçalho mostra o número da posição. Clique simples em outra coluna recomeça só com ela. Máximo de 4 colunas, como no servidor. Visões salvas guardam a ordenação; as antigas (uma coluna só) são convertidas.
- **Backend:** o contrato é o de "Listagens". Filtro de período e de alternância chegam como `filtro=coluna:valor` (`entrega:2026-10-01..2026-10-31`, `prazo:atrasada`); quando surgir a primeira consulta, o `MapaDeListagem` ganha um `FiltroPeriodo` e um filtro por valor nomeado.

### Rotas do cadastro (`RotasDeCadastro`)

Liga a lista ao formulário pela rota da aba: `raiz` (lista) · `raiz/novo` · `raiz/{id}` (consulta, somente leitura) · `raiz/{id}/editar`.

```tsx
<RotasDeCadastro raiz="estoque/produtos" lista={<ProdutosLista />} formulario={(p) => <ProdutoFormulario {...p} />} />
```

Registre a tela em `app/modulos.ts` (frente "cadastros" ou "registros" do módulo certo) e, em `app/App.tsx`, aponte a rota para ela.

## Como criar um cadastro novo (modelo: Clientes)

Os cadastros seguem o de clientes (`desktop/src/renderer/src/features/pessoas/clientes`, `backend/src/ClezarERP.Infra/Services/Pessoas`):

1. **Backend:** entidade tenant (`EntidadeTenant`) com migration que chama `RowLevelSecurity.Aplicar`; constraints no banco para formato de documento, telefone, CEP e unicidade (índice único parcial quando o campo é opcional); serviço com `MapaDeListagem` (ver "Listagens"); controller com `[Authorize(Policy = ComEmpresa)]`, `[Idempotente]` na criação e `PUT` com `versao` (concorrência: versão velha dá 409). Não há DELETE: cadastro com histórico é **desativado**.
2. **Documentos:** use `ClezarERP.Domain.Documentos` e `shared/lib/documentos.ts`. Tudo trafega e é guardado só com dígitos; a máscara é apresentação. Os casos de teste dos dois lados são os mesmos (`docs/testes/documentos.json`).
3. **Desktop:**
   - Um `api.ts` com as chamadas tipadas e a conversão formulário → pedido (vazio vira `null`, dígitos puros).
   - A lista é um `TelaDeListagem` (ver acima): só as colunas com seus filtros e o `carregarDoServidor`.
   - Formulário com `FormularioPadrao`, que serve de cadastro, consulta (somente leitura) e edição. Erros do servidor com `errors` vão para o campo; conflito de versão vira mensagem geral.
   - As rotas ficam num `RotasDeCadastro`.
   - Após salvar, `navegar(rota, { forcar: true })` (não pergunta sobre alterações que acabaram de ser salvas).
4. **Seletor rápido** (`SeletorDeCliente`): combobox por teclado para escolher o registro em telas de venda, ficha e encomenda, com cadastro na hora. Copie o padrão para fornecedor e produto.

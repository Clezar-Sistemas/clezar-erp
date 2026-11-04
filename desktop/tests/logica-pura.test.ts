import { describe, expect, it } from "vitest";
import { centavosDoTexto, centavosParaDecimal, formatarCentavos, limparTextoDeValor, MAXIMO_EM_CENTAVOS, textoDoValor } from "@/shared/inputs/dinheiro";
import { nomeDoCampo, errosPorCampo } from "@/shared/form/erros-do-servidor";
import {
  alterarBusca, alternarColuna, definirLargura, larguraDaColuna, LARGURA_MAXIMA, LARGURA_MINIMA, normalizarLarguras, ordenarComAgrupamento, textoDoGrupo, alternarOrdenacao, colunasVisiveis, configInicial, definirFiltro, irParaPagina, limparFiltros, MAXIMO_DE_ORDENACOES,
  moverColuna, mudarTamanho, normalizarOrdem, paramsIniciais, removerVisao, salvarVisao, temFiltroAtivo, totalDePaginas, type ColunaGrid,
} from "@/shared/grid/logica";
import { ehRotaDeClientes, raizDosClientes } from "@/features/pessoas/clientes/raiz";
import { MODULOS, moduloDaRota, rotaCanonica, tipoDaRota, tituloDaRota } from "@/app/modulos";
import { classificarResposta } from "@/shared/lib/erros";
import { corresponde, rotuloDeTeclas } from "@/app/atalhos";
import { temaEfetivo } from "@/shared/lib/tema";

describe("dinheiro", () => {
  it("formata centavos em reais", () => {
    expect(formatarCentavos(0)).toBe("R$ 0,00");
    expect(formatarCentavos(5)).toBe("R$ 0,05");
    expect(formatarCentavos(1234)).toBe("R$ 12,34");
    expect(formatarCentavos(123456789)).toBe("R$ 1.234.567,89");
  });

  it("digitar 100 são R$ 100,00 e a vírgula separa os centavos", () => {
    expect(centavosDoTexto("100")).toBe(10000);
    expect(centavosDoTexto("100,50")).toBe(10050);
    expect(centavosDoTexto("100,5")).toBe(10050);
    expect(centavosDoTexto("100,05")).toBe(10005);
    expect(centavosDoTexto("100,")).toBe(10000);
    expect(centavosDoTexto(",5")).toBe(50);
    expect(centavosDoTexto("12.34")).toBe(1234);
  });

  it("vazio, só a vírgula e letras valem zero", () => {
    expect(centavosDoTexto("")).toBe(0);
    expect(centavosDoTexto(",")).toBe(0);
    expect(centavosDoTexto("abc")).toBe(0);
  });

  it("limpa o texto digitado: uma vírgula só, até 2 casas, sem letras e sem zeros à esquerda", () => {
    expect(limparTextoDeValor("1,2,3")).toBe("1,23");
    expect(limparTextoDeValor("12,345")).toBe("12,34");
    expect(limparTextoDeValor("a1b0c0")).toBe("100");
    expect(limparTextoDeValor("007")).toBe("7");
    expect(limparTextoDeValor("1.5")).toBe("1,5");
    expect(limparTextoDeValor("9".repeat(20))).toBe("9".repeat(9));
    expect(centavosDoTexto("9".repeat(20) + ",99")).toBe(MAXIMO_EM_CENTAVOS);
  });

  it("o valor volta a texto para editar: sem zeros sobrando, e zero é campo vazio", () => {
    expect(textoDoValor(10000)).toBe("100");
    expect(textoDoValor(8990)).toBe("89,9");
    expect(textoDoValor(8905)).toBe("89,05");
    expect(textoDoValor(5)).toBe("0,05");
    expect(textoDoValor(0)).toBe("");
  });

  it("converte para decimal sem ponto flutuante", () => {
    expect(centavosParaDecimal(1234)).toBe("12.34");
    expect(centavosParaDecimal(5)).toBe("0.05");
    expect(centavosParaDecimal(100000)).toBe("1000.00");
  });
});

describe("erros", () => {
  it("classifica respostas HTTP", () => {
    expect(classificarResposta(401).tipo).toBe("sessao");
    expect(classificarResposta(403).tipo).toBe("permissao");
    expect(classificarResposta(404).tipo).toBe("nao-encontrado");
    expect(classificarResposta(409).tipo).toBe("conflito");
    expect(classificarResposta(400).tipo).toBe("validacao");
    expect(classificarResposta(503, { title: "Não foi possível conectar ao servidor." }).tipo).toBe("rede");
    expect(classificarResposta(500, { traceId: "abc" })).toMatchObject({ tipo: "servidor", rastreio: "abc", repetivel: true });
  });

  it("422 mostra a mensagem de regra de negócio do servidor", () => {
    expect(classificarResposta(422, { title: "Estoque insuficiente." }).detalhe).toBe("Estoque insuficiente.");
  });

  it("não vaza o traceId em erros que não são do servidor e não oferece repetir permissão", () => {
    expect(classificarResposta(403, { traceId: "abc" }).rastreio).toBeUndefined();
    expect(classificarResposta(403).repetivel).toBe(false);
  });

  it("converte os erros de validação do servidor para os nomes dos campos", () => {
    expect(nomeDoCampo("Nome")).toBe("nome");
    expect(nomeDoCampo("EmpresaIds")).toBe("empresaIds");
    expect(nomeDoCampo("Itens[0].Quantidade")).toBe("itens.0.quantidade");
    expect(errosPorCampo({ errors: { Nome: ["Obrigatório", "outra"], Login: ["Inválido"] } })).toEqual({ nome: "Obrigatório", login: "Inválido" });
    expect(errosPorCampo(undefined)).toEqual({});
  });
});

describe("lógica da grid", () => {
  const colunas: ColunaGrid<{ id: string }>[] = [
    { id: "a", titulo: "A", celula: () => null },
    { id: "b", titulo: "B", celula: () => null, visivelPadrao: false },
    { id: "c", titulo: "C", celula: () => null },
  ];

  it("busca e filtros voltam para a primeira página", () => {
    const p = { ...paramsIniciais(), pagina: 4 };
    expect(alterarBusca(p, "ana").pagina).toBe(1);
    expect(definirFiltro(p, "tipo", "atacado")).toMatchObject({ pagina: 1, filtros: { tipo: "atacado" } });
    expect(alterarBusca(p, "").pagina).toBe(4); // sem mudança, não mexe na página
  });

  it("filtro de partida não conta como escolha do usuário e limpar volta a ele", () => {
    const padrao = { ativo: "true" };
    const inicial = paramsIniciais({ filtros: padrao });
    expect(temFiltroAtivo(inicial, padrao)).toBe(false);
    expect(temFiltroAtivo(definirFiltro(inicial, "ativo", "false"), padrao)).toBe(true);
    expect(temFiltroAtivo(alterarBusca(inicial, "x"), padrao)).toBe(true);
    expect(limparFiltros(definirFiltro(alterarBusca(inicial, "x"), "tipo", "a"), padrao)).toMatchObject({ busca: "", filtros: { ativo: "true" }, pagina: 1 });
  });

  it("filtro vazio é removido e limpar zera tudo", () => {
    const p = definirFiltro(definirFiltro(paramsIniciais(), "tipo", "x"), "tipo", "  ");
    expect(p.filtros).toEqual({});
    expect(temFiltroAtivo(alterarBusca(paramsIniciais(), "x"))).toBe(true);
    expect(temFiltroAtivo(limparFiltros(alterarBusca(paramsIniciais(), "x")))).toBe(false);
  });

  it("clique simples: 1º ordena crescente, 2º inverte, 3º tira a ordenação", () => {
    let p = paramsIniciais();
    p = alternarOrdenacao(p, "nome");
    expect(p.ordenar).toEqual([{ coluna: "nome", direcao: "asc" }]);
    p = alternarOrdenacao(p, "nome");
    expect(p.ordenar).toEqual([{ coluna: "nome", direcao: "desc" }]);
    p = alternarOrdenacao(p, "nome");
    expect(p.ordenar).toEqual([]);
  });

  it("clique simples em outra coluna troca toda a ordenação por ela", () => {
    let p = alternarOrdenacao(alternarOrdenacao(paramsIniciais(), "a"), "b", true);
    expect(p.ordenar.map((o) => o.coluna)).toEqual(["a", "b"]);
    p = alternarOrdenacao(p, "c");
    expect(p.ordenar).toEqual([{ coluna: "c", direcao: "asc" }]);
    // clicar numa coluna que está entre várias também recomeça só com ela, crescente
    p = alternarOrdenacao(alternarOrdenacao(alternarOrdenacao(paramsIniciais(), "a"), "b", true), "a");
    expect(p.ordenar).toEqual([{ coluna: "a", direcao: "asc" }]);
  });

  it("Shift+clique soma colunas na ordem do clique; de novo inverte só ela; depois remove só ela", () => {
    let p = alternarOrdenacao(paramsIniciais(), "cidade");
    p = alternarOrdenacao(p, "nome", true);
    expect(p.ordenar).toEqual([{ coluna: "cidade", direcao: "asc" }, { coluna: "nome", direcao: "asc" }]);

    p = alternarOrdenacao(p, "cidade", true);
    expect(p.ordenar).toEqual([{ coluna: "cidade", direcao: "desc" }, { coluna: "nome", direcao: "asc" }]);

    p = alternarOrdenacao(p, "cidade", true);
    expect(p.ordenar).toEqual([{ coluna: "nome", direcao: "asc" }]);
  });

  it("Shift+clique respeita o limite de colunas e volta à página 1", () => {
    let p = { ...paramsIniciais(), pagina: 4 };
    for (const c of ["a", "b", "c", "d", "e"]) p = alternarOrdenacao(p, c, true);
    expect(p.ordenar).toHaveLength(MAXIMO_DE_ORDENACOES);
    expect(p.ordenar.map((o) => o.coluna)).toEqual(["a", "b", "c", "d"]);
    expect(p.pagina).toBe(1);
  });

  it("visões salvas antigas (uma ordem só, ou nenhuma) viram lista; lixo é descartado", () => {
    expect(normalizarOrdem({ coluna: "nome", direcao: "desc" })).toEqual([{ coluna: "nome", direcao: "desc" }]);
    expect(normalizarOrdem(null)).toEqual([]);
    expect(normalizarOrdem(undefined)).toEqual([]);
    expect(normalizarOrdem([{ coluna: "a", direcao: "asc" }, { coluna: 3 }, { coluna: "b", direcao: "sideways" }, { coluna: "c", direcao: "desc" }])).toEqual([
      { coluna: "a", direcao: "asc" },
      { coluna: "c", direcao: "desc" },
    ]);
  });

  it("paginação respeita os limites", () => {
    expect(totalDePaginas(0, 25)).toBe(1);
    expect(totalDePaginas(26, 25)).toBe(2);
    expect(irParaPagina(paramsIniciais(), 99, 60).pagina).toBe(3);
    expect(irParaPagina(paramsIniciais(), 0, 60).pagina).toBe(1);
    expect(mudarTamanho({ ...paramsIniciais(), pagina: 3 }, 50)).toMatchObject({ tamanho: 50, pagina: 1 });
  });

  it("colunas: ordem, ocultas e colunas novas", () => {
    const config = configInicial(colunas);
    expect(colunasVisiveis(colunas, config).map((c) => c.id)).toEqual(["a", "c"]);
    expect(colunasVisiveis(colunas, { ...config, ordemColunas: ["c", "a"], ocultas: [] }).map((c) => c.id)).toEqual(["c", "a", "b"]);
    expect(moverColuna(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(moverColuna(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
  });

  it("nunca deixa a grid sem colunas visíveis", () => {
    expect(alternarColuna(["b"], "a", ["a", "b"])).toEqual(["b"]);
    expect(alternarColuna([], "a", ["a", "b"])).toEqual(["a"]);
    expect(alternarColuna(["a"], "a", ["a", "b"])).toEqual([]);
  });

  it("visões: salvar substitui pelo mesmo nome e remover", () => {
    const config = configInicial(colunas);
    let visoes = salvarVisao([], "Atacado", config);
    visoes = salvarVisao(visoes, "atacado", { ...config, tamanho: 50 });
    expect(visoes).toHaveLength(1);
    expect(visoes[0]!.config.tamanho).toBe(50);
    expect(salvarVisao(visoes, "   ", config)).toHaveLength(1);
    expect(removerVisao(visoes, "atacado")).toEqual([]);
  });
});

describe("atalhos e tema", () => {
  const ev = (o: Partial<KeyboardEventInit> & { key: string }) => ({ metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...o });

  it("mod é Ctrl fora do macOS e Cmd no macOS", () => {
    expect(corresponde(ev({ key: "b", ctrlKey: true }), "mod+b", false)).toBe(true);
    expect(corresponde(ev({ key: "b", metaKey: true }), "mod+b", false)).toBe(false);
    expect(corresponde(ev({ key: "b", metaKey: true }), "mod+b", true)).toBe(true);
    expect(corresponde(ev({ key: "b", ctrlKey: true }), "mod+b", true)).toBe(false);
  });

  it("exige exatamente os modificadores pedidos", () => {
    expect(corresponde(ev({ key: "b" }), "mod+b", false)).toBe(false);
    expect(corresponde(ev({ key: "b", ctrlKey: true, shiftKey: true }), "mod+b", false)).toBe(false);
    expect(corresponde(ev({ key: "F1" }), "f1", false)).toBe(true);
    expect(corresponde(ev({ key: "B", ctrlKey: true, shiftKey: true }), "mod+shift+b", false)).toBe(true);
  });

  it("rótulos legíveis", () => {
    expect(rotuloDeTeclas("mod+b", true)).toBe("⌘B");
    expect(rotuloDeTeclas("mod+b", false)).toBe("Ctrl+B");
  });

  it("tema segue o sistema quando não escolhido", () => {
    expect(temaEfetivo("sistema", true)).toBe("escuro");
    expect(temaEfetivo("sistema", false)).toBe("claro");
    expect(temaEfetivo("claro", true)).toBe("claro");
  });
});

describe("agrupamento e largura das colunas", () => {
  const colunas: ColunaGrid<{ cidade: string }>[] = [
    { id: "cidade", titulo: "Cidade", celula: (l) => l.cidade, ordenavel: true, agrupavel: true },
    { id: "outra", titulo: "Outra", celula: () => "x", larguraPadrao: 200 },
  ];

  it("a coluna do grupo vai na frente da ordenação, mantendo a direção que o usuário deu a ela", () => {
    expect(ordenarComAgrupamento([], null)).toEqual([]);
    expect(ordenarComAgrupamento([{ coluna: "nome", direcao: "desc" }], "cidade")).toEqual([
      { coluna: "cidade", direcao: "asc" },
      { coluna: "nome", direcao: "desc" },
    ]);
    expect(ordenarComAgrupamento([{ coluna: "nome", direcao: "asc" }, { coluna: "cidade", direcao: "desc" }], "cidade")).toEqual([
      { coluna: "cidade", direcao: "desc" },
      { coluna: "nome", direcao: "asc" },
    ]);
  });

  it("texto do grupo: o que a coluna diz, ou o texto da célula; célula que não é texto não agrupa", () => {
    expect(textoDoGrupo(colunas[0]!, { cidade: "Criciúma" })).toBe("Criciúma");
    expect(textoDoGrupo({ ...colunas[0]!, grupo: (l) => l.cidade.toUpperCase() }, { cidade: "Içara" })).toBe("IÇARA");
    expect(textoDoGrupo({ ...colunas[0]!, celula: () => ({}) as never }, { cidade: "x" })).toBe("");
  });

  it("largura: padrão da coluna, mudança dentro dos limites e volta ao padrão", () => {
    const config = configInicial(colunas);
    expect(larguraDaColuna(colunas[0]!, config)).toBe(160);
    expect(larguraDaColuna(colunas[1]!, config)).toBe(200);
    const maior = definirLargura(config, "cidade", 9999);
    expect(larguraDaColuna(colunas[0]!, maior)).toBe(LARGURA_MAXIMA);
    expect(larguraDaColuna(colunas[0]!, definirLargura(config, "cidade", 5))).toBe(LARGURA_MINIMA);
    expect(larguraDaColuna(colunas[0]!, definirLargura(maior, "cidade", undefined))).toBe(160);
  });

  it("larguras vindas do armazenamento: só números, dentro dos limites", () => {
    expect(normalizarLarguras({ a: 300, b: "x", c: 5, d: 99999 })).toEqual({ a: 300, c: LARGURA_MINIMA, d: LARGURA_MAXIMA });
    expect(normalizarLarguras(null)).toEqual({});
  });
});

describe("cadastro de cliente aberto por Vendas e por Encomendas", () => {
  it("Encomendas está liberado e tem o cadastro de cliente como item", () => {
    const encomendas = MODULOS.find((m) => m.id === "encomendas")!;
    expect(encomendas.disponivel).toBe(true);
    expect(encomendas.frentes?.cadastros?.[0]).toMatchObject({ id: "encomendas/clientes", rotulo: "Clientes", disponivel: true });
  });

  it("a rota decide o módulo (e com ele a cor), o título da aba e a aba usada", () => {
    expect(moduloDaRota("encomendas/clientes")?.id).toBe("encomendas");
    expect(moduloDaRota("encomendas/clientes/c1/editar")?.id).toBe("encomendas");
    expect(moduloDaRota("cadastros/clientes/c1")?.id).toBe("vendas");
    expect(tituloDaRota("encomendas/clientes")).toBe("Clientes");
    expect(tituloDaRota("encomendas/clientes/c1")).toBe("Cadastro de cliente");
    // É a mesma tela: uma aba só, qualquer que seja o módulo que a abriu.
    expect(tipoDaRota("encomendas/clientes/c1")).toBe(tipoDaRota("cadastros/clientes/c1"));
    expect(tipoDaRota("encomendas/clientes")).toBe(tipoDaRota("cadastros/clientes"));
    expect(tipoDaRota("encomendas/clientes")).not.toBe(tipoDaRota("encomendas/clientes/c1"));
    expect(rotaCanonica("encomendas/clientes/c1/editar")).toBe("cadastros/clientes/c1/editar");
    expect(rotaCanonica("vendas/nova")).toBe("vendas/nova");
  });

  it("as telas de cliente seguem a raiz da rota em que estão", () => {
    expect(raizDosClientes("encomendas/clientes/novo")).toBe("encomendas/clientes");
    expect(raizDosClientes("cadastros/clientes")).toBe("cadastros/clientes");
    expect(raizDosClientes("qualquer/coisa")).toBe("cadastros/clientes");
    expect(ehRotaDeClientes("encomendas/clientes/c1")).toBe(true);
    expect(ehRotaDeClientes("encomendas/consultar")).toBe(false);
  });
});

describe("revendedor é outro cadastro, em Fichas", () => {
  it("Fichas está liberado, com Revendedores como item, e a rota vale para o módulo, o título e a aba", () => {
    const fichas = MODULOS.find((m) => m.id === "fichas")!;
    expect(fichas.disponivel).toBe(true);
    expect(fichas.frentes?.cadastros?.[0]).toMatchObject({ id: "fichas/revendedores", rotulo: "Revendedores", disponivel: true });
    expect(moduloDaRota("fichas/revendedores/r1/editar")?.id).toBe("fichas");
    expect(tituloDaRota("fichas/revendedores")).toBe("Revendedores");
    expect(tituloDaRota("fichas/revendedores/r1")).toBe("Cadastro de revendedor");
    expect(tipoDaRota("fichas/revendedores/r1")).toBe("fichas/revendedores#registro");
    expect(tipoDaRota("fichas/revendedores/r1")).not.toBe(tipoDaRota("cadastros/clientes/c1"));
  });
});

describe("fornecedor é cadastro de Compras", () => {
  it("Compras está liberado, com Fornecedores como item, e a rota vale para o módulo, o título e a aba", () => {
    const compras = MODULOS.find((m) => m.id === "compras")!;
    expect(compras.disponivel).toBe(true);
    expect(compras.frentes?.cadastros?.[0]).toMatchObject({ id: "compras/fornecedores", rotulo: "Fornecedores", disponivel: true });
    expect(moduloDaRota("compras/fornecedores/f1/editar")?.id).toBe("compras");
    expect(tituloDaRota("compras/fornecedores")).toBe("Fornecedores");
    expect(tituloDaRota("compras/fornecedores/f1")).toBe("Cadastro de fornecedor");
    expect(tipoDaRota("compras/fornecedores/f1")).toBe("compras/fornecedores#registro");
  });
});

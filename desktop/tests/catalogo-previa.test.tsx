// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({ carregarModelos: vi.fn(), obterDadosDoCatalogo: vi.fn(), obterModelo: vi.fn() }));
vi.mock("@/features/estoque/catalogo/api", () => api);
vi.mock("@/features/estoque/categorias/api", () => ({ obterArvoreDeCategorias: () => Promise.resolve([]) }));
vi.mock("@/features/estoque/colecoes/api", async (original) => ({ ...(await original<object>()), carregarColecoes: () => Promise.resolve({ itens: [], total: 0 }) }));
const grades = vi.hoisted(() => ({ carregarGrades: vi.fn() }));
vi.mock("@/features/estoque/grades/api", () => grades);

const { GerarCatalogo } = await import("@/features/estoque/catalogo/GerarCatalogo");
const { DoIndice, QuaisTamanhos } = await import("@/features/estoque/catalogo/editor/paineis/DoCadastro");
const { MODELO_PADRAO } = await import("@/features/estoque/catalogo/modeloPadrao");
const { itensDoIndice } = await import("@/features/estoque/catalogo/indice");
const { dadosDeExemplo, paginar } = await import("@/features/estoque/catalogo/paginar");
const { lerArquivo, escreverArquivo } = await import("@/features/estoque/catalogo/arquivo/formato");

const exemplo = dadosDeExemplo();
const produto = (tamanhos: string[]) => ({ ...exemplo.secoes[0]!.produtos[0]!, tamanhos });
const dados = {
  empresa: exemplo.empresa,
  secoes: [
    { nome: "Infantil", produtos: [produto(["2", "4"])] },
    { nome: "Pantufas › Adulto", produtos: [produto(["36", "38"])] },
  ],
};
const folhaDeTamanhos = (id: string, antesDaCategoria: string) => ({ ...MODELO_PADRAO.paginas[1]!, id, antesDaCategoria });

beforeEach(() => vi.resetAllMocks());

describe("páginas presas a uma categoria", () => {
  const documento = { ...MODELO_PADRAO, paginas: [MODELO_PADRAO.paginas[0]!, folhaDeTamanhos("pantufa", "Pantufas"), folhaDeTamanhos("adulto", "Adulto"), MODELO_PADRAO.paginas[2]!] };

  it("entram antes dos produtos dela, com os tamanhos dela; sem a categoria, ficam de fora", () => {
    const folhas = paginar(documento, dados, "varejo");

    expect(folhas.map((f) => f.pagina.id)).toEqual(["capa", "produtos", "pantufa", "produtos"]);
    expect(folhas.map((f) => f.contexto.tamanhos)).toEqual([["2", "4", "36", "38"], ["2", "4"], ["36", "38"], ["36", "38"]]);
    // O índice leva à página que abre a categoria.
    expect(folhas[0]!.contexto.indice.map((i) => i.pagina)).toEqual([2, 3]);
    expect(folhas[2]!.ancora).toBe("categoria-2");
  });

  it("a categoria e os grupos escolhidos vão no arquivo exportado", () => {
    const grupos = [{ titulo: "Adulto", tamanhos: ["P", "M"] }];
    const comGrupos = { ...documento, cartao: { ...documento.cartao, elementos: [{ id: "t", tipo: "tamanhos" as const, x: 0, y: 0, largura: 10, altura: 10, grupos }] } };

    const lido = lerArquivo(escreverArquivo({ nome: "x", documento: comGrupos, imagens: {} }), "x");

    expect(lido.ok && lido.arquivo.documento.cartao.elementos[0]!.grupos).toEqual(grupos);
    expect(lido.ok && lido.arquivo.documento.paginas[1]!.antesDaCategoria).toBe("Pantufas");
  });
});

describe("escolher os tamanhos", () => {
  it("adiciona grades da empresa, uma atrás da outra, e deixa tirar tamanhos", async () => {
    grades.carregarGrades.mockResolvedValue({ itens: [{ id: "g1", nome: "Adulto", tamanhos: ["P", "M", "G"], ativo: true }], total: 1 });
    const aoMudar = vi.fn();
    render(
      <ToastProvider>
        <QuaisTamanhos grupos={[{ titulo: "Infantil", tamanhos: ["2", "4"] }]} aoMudar={aoMudar} />
      </ToastProvider>,
    );

    await screen.findByRole("option", { name: "Adulto" });
    await userEvent.selectOptions(screen.getByLabelText("Adicionar grade"), "g1");
    expect(aoMudar).toHaveBeenLastCalledWith([{ titulo: "Infantil", tamanhos: ["2", "4"] }, { titulo: "Adulto", tamanhos: ["P", "M", "G"] }]);

    await userEvent.type(screen.getByLabelText("Tamanhos do grupo 1"), "{Backspace}{Backspace}{Backspace}");
    expect(aoMudar).toHaveBeenLastCalledWith([{ titulo: "Infantil", tamanhos: ["2"] }]);
  });
});

describe("gerar catálogo", () => {
  it("monta a prévia sozinho e refaz a cada escolha", async () => {
    api.carregarModelos.mockResolvedValue({ itens: [], total: 0 });
    api.obterDadosDoCatalogo.mockResolvedValue(dados);
    render(
      <ToastProvider>
        <GerarCatalogo />
      </ToastProvider>,
    );

    expect(await screen.findByRole("status", {}, { timeout: 2000 })).toHaveProperty("textContent", "4 páginas");
    expect(screen.queryByRole("button", { name: "Ver prévia" })).toBeNull();

    api.obterDadosDoCatalogo.mockResolvedValue({ ...dados, secoes: [dados.secoes[0]!] });
    await userEvent.click(screen.getByLabelText("Só produtos com estoque"));

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("3 páginas"), { timeout: 2000 });
    expect(api.obterDadosDoCatalogo).toHaveBeenLastCalledWith({ categoriaIds: [], colecaoIds: [], produtoIds: [], somenteComEstoque: true });
  });
});

describe("índice configurável", () => {
  const itens = [
    { nome: "Infantil › Curto", pagina: 3, destaque: "#111111", ancora: "categoria-1" },
    { nome: "Infantil › Longo", pagina: 4, destaque: "#222222", ancora: "categoria-2" },
    { nome: "Pantufas", pagina: 6, destaque: "#333333", ancora: "categoria-3" },
  ];

  it("esconde categorias e encurta ou junta os nomes sem perder o destino do link", () => {
    expect(itensDoIndice(itens, { ocultas: ["Infantil"] }).map((i) => [i.nome, i.ancora])).toEqual([["Pantufas", "categoria-3"]]);
    expect(itensDoIndice(itens, { nomes: "ultimo" }).map((i) => i.nome)).toEqual(["Curto", "Longo", "Pantufas"]);
    expect(itensDoIndice(itens, { nomes: "principais" }).map((i) => [i.nome, i.pagina])).toEqual([["Infantil", 3], ["Pantufas", 6]]);
    expect(itensDoIndice(itens)).toEqual(itens);
  });

  it("o painel grava as escolhas no elemento", async () => {
    const aoMudar = vi.fn();
    render(
      <ToastProvider>
        <DoIndice elemento={{ id: "i", tipo: "indice", x: 0, y: 0, largura: 10, altura: 10 }} paginas={MODELO_PADRAO.paginas} aoMudar={aoMudar} />
      </ToastProvider>,
    );

    await userEvent.selectOptions(screen.getByLabelText("Estilo"), "pontilhado");
    expect(aoMudar).toHaveBeenLastCalledWith({ indice: { estilo: "pontilhado" } });
    await userEvent.click(screen.getByLabelText("Número da página"));
    expect(aoMudar).toHaveBeenLastCalledWith({ indice: { semPagina: true } });
  });
});

describe("índice escrito", () => {
  const indice = { semCategorias: true, escritos: [{ texto: "Nossas medidas" }, { texto: "Como pedir", paginaId: "pedir" }, { texto: "Contracapa", pagina: 4 }, { texto: "Só pantufas", paginaId: "pantufa" }, { texto: "Longe demais", pagina: 99 }] };
  const documento = { ...MODELO_PADRAO, paginas: [{ ...MODELO_PADRAO.paginas[0]!, elementos: [{ id: "i", tipo: "indice" as const, x: 0, y: 0, largura: 100, altura: 100, indice }] }, MODELO_PADRAO.paginas[1]!, MODELO_PADRAO.paginas[2]!, folhaDeTamanhos("pantufa", "Calçados")] };

  it("numera pela página apontada, dá âncora a ela e omite o destino que não existe", () => {
    const folhas = paginar(documento, dados, "varejo");

    const linhas = itensDoIndice(folhas[0]!.contexto.indice, indice, folhas[0]!.contexto.folhas);

    expect(linhas.map((l) => [l.nome, l.pagina, l.ancora])).toEqual([["Nossas medidas", undefined, undefined], ["Como pedir", 2, "pagina-2"], ["Contracapa", 4, "categoria-2"]]);
    expect(folhas.map((f) => f.ancora)).toEqual([undefined, "pagina-2", "categoria-1", "categoria-2"]);
  });

  it("o painel escreve um item e escolhe a página que ele acessa", async () => {
    const aoMudar = vi.fn();
    const elemento = { id: "i", tipo: "indice" as const, x: 0, y: 0, largura: 10, altura: 10, indice: { escritos: [{ texto: "Como pedir" }] } };
    render(
      <ToastProvider>
        <DoIndice elemento={elemento} paginas={MODELO_PADRAO.paginas} aoMudar={aoMudar} />
      </ToastProvider>,
    );

    await userEvent.selectOptions(screen.getByLabelText("Destino do item 1"), "pedir");

    expect(aoMudar).toHaveBeenLastCalledWith({ indice: { escritos: [{ texto: "Como pedir", paginaId: "pedir" }] } });
  });
});

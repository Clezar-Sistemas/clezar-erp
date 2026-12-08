// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { escreverArquivo, lerArquivo } from "@/features/estoque/catalogo/arquivo/formato";
import { guiaParaIa } from "@/features/estoque/catalogo/arquivo/guiaParaIa";
import { corDaCategoria } from "@/features/estoque/catalogo/cores";
import { FolhaDoCatalogo } from "@/features/estoque/catalogo/Desenho";
import { mudarFormato } from "@/features/estoque/catalogo/editor/documento";
import { familiaDaFonte, lerFonte, TAMANHO_MAXIMO_DA_FONTE } from "@/features/estoque/catalogo/fontes";
import { destinoDoLink } from "@/features/estoque/catalogo/links";
import type { Documento, Elemento } from "@/features/estoque/catalogo/modelo";
import { MODELO_PADRAO } from "@/features/estoque/catalogo/modeloPadrao";
import { ordenarProdutos } from "@/features/estoque/catalogo/ordem";
import { dadosDeExemplo, paginar } from "@/features/estoque/catalogo/paginar";

const exemplo = dadosDeExemplo();
const base = exemplo.secoes[0]!.produtos[0]!;
const caixa = { x: 10, y: 10, largura: 40, altura: 20 };
const elemento = (mais: Partial<Elemento> & Pick<Elemento, "tipo">): Elemento => ({ id: mais.tipo, ...caixa, ...mais });

/** Uma capa com os elementos dados e a página de produtos do modelo pronto. */
const modelo = (elementos: Elemento[], mais: Partial<Documento> = {}): Documento => ({
  ...MODELO_PADRAO,
  paginas: [{ ...MODELO_PADRAO.paginas[0]!, elementos }, MODELO_PADRAO.paginas[2]!],
  ...mais,
});

const desenhar = (documento: Documento, dados = exemplo, folha = 0) => render(<FolhaDoCatalogo folha={paginar(documento, dados, "varejo")[folha]!} cartao={documento.cartao} />);
const noCartao = (elementos: Elemento[]): Documento => ({ ...modelo([]), cartao: { largura: 90, altura: 123, elementos } });

describe("links em qualquer elemento", () => {
  const contexto = (documento: Documento) => paginar(documento, exemplo, "varejo")[0]!.contexto;

  it("leva ao Instagram, a um endereço da web ou a uma página do catálogo, que ganha o destino", () => {
    const forma = elemento({ tipo: "forma", link: "pagina", linkPaginaId: "produtos" });
    const documento = modelo([forma]);

    expect(destinoDoLink({ ...forma, link: "instagram" }, contexto(documento))).toBe("https://instagram.com/suaempresa");
    expect(destinoDoLink({ ...forma, link: "site", linkUrl: "minhaloja.com.br/novidades" }, contexto(documento))).toBe("https://minhaloja.com.br/novidades");
    // O modelo pode ter sido importado: só endereço da web vira link.
    expect(destinoDoLink({ ...forma, link: "site", linkUrl: "javascript:alert(1)" }, contexto(documento))).toBeUndefined();
    expect(destinoDoLink({ ...forma, linkPaginaId: "nao-existe" }, contexto(documento))).toBeUndefined();

    desenhar(documento);
    expect(screen.getByRole("link", { name: "Link" }).getAttribute("href")).toBe("#categoria-1");
  });
});

describe("tamanhos sem estoque", () => {
  const texto = (semEstoque: Elemento["semEstoque"]) => noCartao([elemento({ tipo: "texto", texto: "Tamanhos: {produto.tamanhos}", semEstoque })]);
  const um = { ...exemplo, secoes: [{ nome: "Infantil", produtos: [{ ...base, tamanhos: ["2", "4", "6"], tamanhosComEstoque: ["4"] }] }] };

  it("saem riscados ou ficam de fora", () => {
    const { container, unmount } = desenhar(texto("riscar"), um, 1);
    expect(container.textContent).toContain("Tamanhos: 2 · 4 · 6");
    expect([...container.querySelectorAll("s")].map((s) => s.textContent)).toEqual(["2", "6"]);
    unmount();

    expect(desenhar(texto("esconder"), um, 1).container.textContent).toContain("Tamanhos: 4");
  });
});

describe("outras fotos", () => {
  const segunda = noCartao([elemento({ tipo: "imagem", origem: "foto", numeroDaFoto: 2 })]);
  const com = (outrasFotos: string[]) => ({ ...exemplo, secoes: [{ nome: "Infantil", produtos: [{ ...base, imagemUrl: "https://x/1.png", outrasFotos }] }] });

  it("mostra a foto pedida", () => {
    const { container } = desenhar(segunda, com(["https://x/2.png"]), 1);

    expect(container.querySelector("img")!.getAttribute("src")).toBe("https://x/2.png");
  });
});

describe("cor por categoria", () => {
  it("vale para a categoria e as de baixo; a mais específica ganha", () => {
    const documento = { destaques: ["#111111", "#222222"], coresPorCategoria: { Infantil: "#aaaaaa", "Infantil › Pantufas": "#bbbbbb" } };

    expect([corDaCategoria(documento, "Infantil › Curto", 0), corDaCategoria(documento, "Infantil › Pantufas", 0), corDaCategoria(documento, "Adulto", 1)]).toEqual(["#aaaaaa", "#bbbbbb", "#222222"]);
  });
});

describe("ordem dos produtos", () => {
  const produtos = [
    { ...base, referencia: "A", nome: "Zebra", precoVarejo: 20, cadastradoEm: "2026-01-01T00:00:00Z" },
    { ...base, referencia: "B", nome: "Abelha", precoVarejo: 30, cadastradoEm: "2026-03-01T00:00:00Z" },
    { ...base, referencia: "C", nome: "Gato", precoVarejo: 10, cadastradoEm: "2026-02-01T00:00:00Z" },
  ];
  const dados = { ...exemplo, secoes: [{ nome: "x", produtos }] };

  it.each([
    ["referencia", "ABC"],
    ["nome", "BCA"],
    ["menor-preco", "CAB"],
    ["maior-preco", "BAC"],
    ["lancamentos", "BCA"],
  ] as const)("%s", (ordem, esperada) => {
    expect(ordenarProdutos(dados, ordem, "varejo").secoes[0]!.produtos.map((p) => p.referencia).join("")).toBe(esperada);
  });
});

describe("formato da folha", () => {
  it("reposiciona o que está nas páginas e a folha sai no tamanho novo", () => {
    const celular = mudarFormato(MODELO_PADRAO, { largura: 105, altura: 297 });

    expect(celular.folha).toEqual({ largura: 105, altura: 297 });
    expect(celular.paginas[2]!.area).toMatchObject({ x: 6, largura: 93, altura: 252 });
    const { container } = desenhar(celular);
    expect(container.querySelector<HTMLElement>(".folha-do-catalogo")!.style.width).toBe("105mm");
  });
});

describe("fonte da empresa", () => {
  it("aceita só arquivo de fonte e dentro do limite", async () => {
    const lida = await lerFonte(new File([new Uint8Array([0, 1, 0, 0, 9])], "Fofa.ttf"));

    expect(lida.ok && [lida.fonte.nome, lida.fonte.dados]).toEqual(["Fofa", "AAEAAAk="]);
    expect((await lerFonte(new File(["não é fonte"], "x.ttf"))).ok).toBe(false);
    expect((await lerFonte(new File([new Uint8Array(TAMANHO_MAXIMO_DA_FONTE + 1)], "grande.ttf"))).ok).toBe(false);
  });
});

describe("arquivo do modelo", () => {
  const documento = modelo(
    [
      elemento({ tipo: "texto", texto: "x", fonte: familiaDaFonte("abc"), link: "site", linkUrl: "a.com", semEstoque: "riscar" }),
      elemento({ tipo: "tamanhos", quadro: { cores: ["#101010"], legenda: "", largura: 20, raio: 0, contorno: true } }),
      elemento({ tipo: "selos", selo: { mostrar: "imagem", deitado: true } }),
      elemento({ tipo: "imagem", origem: "foto", numeroDaFoto: 3, link: "pagina", linkPaginaId: "produtos" }),
    ],
    { folha: { largura: 108, altura: 192 }, coresPorCategoria: { Infantil: "#e07b24" }, fontes: [{ id: "abc", nome: "Fofa", dados: "AAEAAAk=" }] },
  );

  it("leva todas as escolhas novas na exportação", () => {
    const lido = lerArquivo(escreverArquivo({ nome: "x", documento, imagens: {} }), "x");

    expect(lido.ok && lido.arquivo.documento).toEqual(documento);
  });

  it("o guia da IA não carrega o arquivo da fonte", () => {
    const guia = guiaParaIa("x", documento);

    expect(guia).not.toContain("AAEAAAk=");
    expect(guia).not.toContain("propria-abc");
  });
});

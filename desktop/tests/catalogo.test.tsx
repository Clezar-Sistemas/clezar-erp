// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { salvarPdf } from "../src/main/pdf";

const api = vi.hoisted(() => ({ obterModelo: vi.fn(), criarModelo: vi.fn(), atualizarModelo: vi.fn(), enviarImagemDoModelo: vi.fn(), obterDadosDoCatalogo: vi.fn(), carregarModelos: vi.fn() }));
vi.mock("@/features/estoque/catalogo/api", () => api);

const { EditorDeModelo } = await import("@/features/estoque/catalogo/editor/EditorDeModelo");
const { MODELO_PADRAO } = await import("@/features/estoque/catalogo/modeloPadrao");
const { dadosDeExemplo, paginar } = await import("@/features/estoque/catalogo/paginar");
const { lerDocumento, linkDoWhatsapp, preencher } = await import("@/features/estoque/catalogo/modelo");
const { desfazer, novoHistorico, redimensionar, refazer, registrar } = await import("@/features/estoque/catalogo/editor/geometria");
const { reordenar } = await import("@/features/estoque/catalogo/editor/documento");

const dados = dadosDeExemplo();
const produto = (n: number) => ({ ...dados.secoes[0]!.produtos[0]!, id: `p${n}`, referencia: `R${n}` });

describe("montagem do catálogo", () => {
  it("repete a página de produtos por categoria e o índice aponta a primeira de cada uma", () => {
    const folhas = paginar(MODELO_PADRAO, { empresa: dados.empresa, secoes: [{ nome: "Curto", produtos: [1, 2, 3, 4, 5].map(produto) }, { nome: "Longo", produtos: [produto(6)] }] }, "varejo");

    expect(folhas.map((f) => f.pagina.id)).toEqual(["capa", "pedir", "produtos", "produtos", "produtos"]);
    expect(folhas.map((f) => f.produtos.length)).toEqual([0, 0, 4, 1, 1]);
    expect(folhas[0]!.contexto.indice.map((i) => [i.nome, i.pagina])).toEqual([["Curto", 3], ["Longo", 5]]);
    expect(folhas.map((f) => f.ancora)).toEqual([undefined, undefined, "categoria-1", undefined, "categoria-2"]);
  });

  it("preenche os campos e monta o link do WhatsApp com o país", () => {
    const contexto = { ...paginar(MODELO_PADRAO, dados, "atacado")[2]!.contexto, produto: produto(1) };

    expect(preencher("{produto.referencia} {produto.preco} {nada}", contexto).replace(/\s/g, " ")).toBe("R1 R$ 39,90 {nada}");
    expect(linkDoWhatsapp(contexto, "Quero {produto.referencia}")).toBe("https://wa.me/5548999999999?text=Quero%20R1");
    expect(linkDoWhatsapp({ ...contexto, empresa: { ...contexto.empresa, whatsapp: null } }, "x")).toBeUndefined();
  });

  it("recusa um documento de outro formato", () => {
    expect(lerDocumento(MODELO_PADRAO)).toBe(MODELO_PADRAO);
    expect(lerDocumento({ versao: 99 })).toBeNull();
    expect(lerDocumento(null)).toBeNull();
  });
});

describe("contas do editor", () => {
  it("redimensiona mantendo o lado oposto parado, também girado", () => {
    expect(redimensionar({ x: 10, y: 10, largura: 20, altura: 10 }, { h: 1, v: 1 }, 5, 5)).toMatchObject({ x: 10, y: 10, largura: 25, altura: 15 });
    expect(redimensionar({ x: 10, y: 10, largura: 20, altura: 10 }, { h: -1, v: 0 }, -5, 9)).toMatchObject({ x: 5, y: 10, largura: 25, altura: 10 });
    // Girada 90°, a borda "direita" aponta para baixo: puxar para baixo alarga.
    expect(redimensionar({ x: 10, y: 10, largura: 20, altura: 10, rotacao: 90 }, { h: 1, v: 0 }, 0, 4)).toMatchObject({ largura: 24, altura: 10, x: 8, y: 12 });
  });

  it("desfaz e refaz, juntando as mudanças do mesmo grupo", () => {
    let h = novoHistorico(1);
    h = registrar(h, 2, "digitar");
    h = registrar(h, 3, "digitar");

    expect(desfazer(h).atual).toBe(1);
    expect(refazer(desfazer(h)).atual).toBe(3);
  });

  it("muda a camada", () => {
    const ids = (d: typeof MODELO_PADRAO) => d.cartao.elementos.map((e) => e.id).slice(0, 3);

    expect(ids(reordenar(MODELO_PADRAO, "cartao", ["cartao1"], "avancar"))).toEqual(["cartao2", "cartao1", "cartao3"]);
    expect(reordenar(MODELO_PADRAO, "cartao", ["cartao1"], "frente").cartao.elementos.at(-1)!.id).toBe("cartao1");
  });
});

describe("salvar o PDF", () => {
  const deps = () => ({ escolherDestino: vi.fn().mockResolvedValue("/tmp/c.pdf"), imprimir: vi.fn().mockResolvedValue(new Uint8Array([1])), gravar: vi.fn().mockResolvedValue(undefined), mostrar: vi.fn() });

  it("grava no destino escolhido, com um nome de arquivo seguro", async () => {
    const d = deps();

    expect(await salvarPdf('Catálogo "A/B"', d)).toEqual({ ok: true });
    expect(d.escolherDestino).toHaveBeenCalledWith("Catálogo A B.pdf");
    expect(d.gravar).toHaveBeenCalledWith("/tmp/c.pdf", new Uint8Array([1]));
  });

  it("desistir não imprime, e falha ao gravar vira aviso", async () => {
    const d = deps();
    d.escolherDestino.mockResolvedValueOnce(null);
    expect(await salvarPdf("x", d)).toEqual({ ok: false, cancelado: true });
    expect(d.imprimir).not.toHaveBeenCalled();

    d.gravar.mockRejectedValueOnce(new Error("ocupado"));
    expect(await salvarPdf("x", d)).toMatchObject({ ok: false, erro: expect.stringContaining("PDF") });
  });
});

describe("editor de modelo", () => {
  beforeEach(() => {
    for (const f of Object.values(api)) f.mockReset();
    api.obterDadosDoCatalogo.mockResolvedValue({ empresa: dados.empresa, secoes: [] });
    api.criarModelo.mockImplementation(async (p) => ({ ok: true, registro: { id: "m1", versao: 1, ...p } }));
  });

  const abrir = (id?: string) =>
    render(
      <ToastProvider>
        <ConfirmacaoProvider>
          <AtalhosProvider>
            <NavegacaoProvider inicial="empresa/modelos-de-catalogo/novo">
              <EditorDeModelo id={id} />
            </NavegacaoProvider>
          </AtalhosProvider>
        </ConfirmacaoProvider>
      </ToastProvider>,
    );

  const campo = (nome: string) => screen.getByLabelText(nome) as HTMLInputElement;
  const camadas = () => within(screen.getByRole("listbox", { name: "Camadas" })).getAllByRole("option").map((o) => o.getAttribute("aria-label"));
  const area = () => document.querySelector("[data-area-de-trabalho]") as HTMLElement;
  const teclar = (key: string, extra: Partial<KeyboardEventInit> = {}) => fireEvent.keyDown(screen.getByRole("heading", { name: "Editor de modelo de catálogo" }), { key, ...extra });
  /** Arrasta na folha vazia, de um ponto a outro (em pixels), sem grudar nas guias. */
  const riscar = (...pontos: [number, number][]) => {
    fireEvent.pointerDown(area(), { button: 0, clientX: pontos[0]![0], clientY: pontos[0]![1] });
    for (const [x, y] of pontos.slice(1)) fireEvent(window, new MouseEvent("pointermove", { clientX: x, clientY: y, altKey: true }));
    fireEvent(window, new MouseEvent("pointerup"));
  };
  const salvar = async (nome = "Varejo") => {
    await userEvent.type(screen.getByLabelText("Nome do modelo"), nome);
    await userEvent.click(screen.getByRole("button", { name: "Salvar modelo" }));
    await waitFor(() => expect(api.criarModelo).toHaveBeenCalledOnce());
    return api.criarModelo.mock.calls[0]![0];
  };

  it("desenha um texto na folha, arrasta, e salva o modelo com ele", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Texto" }));
    riscar([100, 100]);
    const alvo = screen.getByRole("button", { name: "Texto: Novo texto" });
    const antes = Number(campo("X (mm)").value);

    fireEvent.pointerDown(alvo, { button: 0, clientX: 0, clientY: 0 });
    fireEvent(window, new MouseEvent("pointermove", { clientX: 30, clientY: 0, altKey: true }));
    fireEvent(window, new MouseEvent("pointerup"));
    expect(Number(campo("X (mm)").value)).toBeGreaterThan(antes);

    const pedido = await salvar();
    expect(pedido.nome).toBe("Varejo");
    expect(pedido.documento.paginas[0].elementos.at(-1)).toMatchObject({ tipo: "texto", texto: "Novo texto" });
  });

  it("desenha retângulo, linha, traço à mão e forma com a caneta, e tudo vai no modelo", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Retângulo" }));
    riscar([10, 10], [110, 60]);
    await userEvent.click(screen.getByRole("button", { name: "Seta" }));
    riscar([10, 10], [10, 110]);
    await userEvent.click(screen.getByRole("button", { name: "Desenho à mão livre" }));
    riscar([10, 10], [40, 80], [90, 20]);
    await userEvent.click(screen.getByRole("button", { name: "Caneta" }));
    riscar([20, 20]);
    riscar([120, 20]);
    riscar([60, 120]);
    riscar([21, 21]);

    const elementos = (await salvar()).documento.paginas[0].elementos.slice(-4);
    expect(elementos[0]).toMatchObject({ tipo: "forma" });
    expect(elementos[0].largura).toBeGreaterThan(elementos[0].altura);
    expect(elementos[1]).toMatchObject({ tipo: "linha", pontaFinal: "seta", rotacao: 90 });
    expect(elementos[2]).toMatchObject({ tipo: "desenho", curvo: true });
    expect(elementos[2].pontos.length).toBeGreaterThan(2);
    expect(elementos[3]).toMatchObject({ tipo: "desenho", fechado: true });
  });

  it("redimensiona e gira pelas alças, move vários juntos e desfaz", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Polígono" }));
    const puxar = (alca: HTMLElement, x: number, y: number) => {
      fireEvent.pointerDown(alca, { button: 0, clientX: 0, clientY: 0 });
      fireEvent(window, new MouseEvent("pointermove", { clientX: x, clientY: y, altKey: true }));
      fireEvent(window, new MouseEvent("pointerup"));
    };
    const [largura, altura] = [Number(campo("Largura").value), Number(campo("Altura").value)];

    puxar(screen.getByLabelText("Redimensionar pela borda direita"), 60, 0);
    expect(Number(campo("Largura").value)).toBeGreaterThan(largura);
    expect(Number(campo("Altura").value)).toBe(altura);

    // Puxar o giro para a direita do centro deixa o elemento deitado.
    puxar(screen.getByLabelText("Girar"), 5000, 560);
    expect(Number(campo("Giro (graus)").value)).toBe(90);

    teclar("z", { ctrlKey: true });
    expect(Number(campo("Giro (graus)").value)).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: "Estrela" }));
    fireEvent.pointerDown(within(area()).getByRole("button", { name: "Polígono" }), { button: 0, shiftKey: true });
    puxar(within(area()).getByRole("button", { name: "Estrela" }), 0, 40);
    teclar("ArrowRight", { shiftKey: true });

    const [poligono, estrela] = (await salvar()).documento.paginas[0].elementos.slice(-2);
    expect(poligono.y).toBeGreaterThan(134);
    expect(estrela.y).toBeGreaterThan(133);
  });

  it("exclui pelo teclado, desfaz, copia e cola", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Polígono" }));
    const formas = () => within(area()).queryAllByRole("button", { name: "Polígono" }).length;
    const com = formas();

    teclar("Delete");
    expect(formas()).toBe(com - 1);
    teclar("z", { ctrlKey: true });
    expect(formas()).toBe(com);

    teclar("a", { ctrlKey: true });
    teclar("c", { ctrlKey: true });
    teclar("v", { ctrlKey: true });
    expect(formas()).toBeGreaterThan(com);
  });

  it("nas camadas: reordena arrastando, agrupa, renomeia, oculta e bloqueia", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Polígono" }));
    fireEvent.click(screen.getByRole("button", { name: "Estrela" }));
    await userEvent.click(screen.getByRole("tab", { name: "Camadas" }));
    expect(camadas().slice(0, 2)).toEqual(["Estrela", "Polígono"]);

    const linha = (nome: string) => within(screen.getByRole("listbox", { name: "Camadas" })).getByRole("option", { name: nome });
    // O jsdom não mede a posição do ponteiro: soltar sobre uma linha põe logo abaixo dela.
    fireEvent.dragStart(linha("Estrela"));
    fireEvent.dragOver(linha("Polígono"));
    fireEvent.drop(linha("Polígono"));
    expect(camadas().slice(0, 2)).toEqual(["Polígono", "Estrela"]);

    await userEvent.click(linha("Estrela"));
    fireEvent.click(linha("Polígono"), { shiftKey: true });
    teclar("g", { ctrlKey: true });
    expect(camadas()[0]).toBe("Grupo 1");

    await userEvent.dblClick(linha("Estrela"));
    await userEvent.clear(screen.getByLabelText("Nome da camada"));
    await userEvent.type(screen.getByLabelText("Nome da camada"), "Brilho{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Ocultar Brilho" }));
    await userEvent.click(screen.getByRole("button", { name: "Bloquear Polígono" }));
    // Oculto e bloqueado saem da prancheta.
    expect(within(area()).queryByRole("button", { name: "Brilho" })).not.toBeInTheDocument();
    expect(within(area()).queryByRole("button", { name: "Polígono" })).not.toBeInTheDocument();

    const elementos = (await salvar()).documento.paginas[0].elementos;
    const grupo = elementos.filter((e: { grupo?: string }) => e.grupo);
    expect(grupo).toHaveLength(2);
    expect(grupo.map((e: { oculto?: boolean }) => Boolean(e.oculto))).toContain(true);
    expect(grupo.map((e: { bloqueado?: boolean }) => Boolean(e.bloqueado))).toContain(true);
  });

  it("duplica, reordena e exclui páginas", async () => {
    abrir();
    const paginas = () => within(screen.getByRole("navigation", { name: "Páginas do modelo" })).getAllByRole("listitem").map((li) => within(li).getAllByRole("button")[0]!.getAttribute("aria-label"));
    const inicio = paginas();

    await userEvent.click(screen.getByRole("button", { name: "Opções da página Capa" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Duplicar página" }));
    expect(paginas()).toEqual(["Capa", "Capa (cópia)", ...inicio.slice(1)]);

    const itens = within(screen.getByRole("navigation", { name: "Páginas do modelo" })).getAllByRole("listitem");
    fireEvent.dragStart(itens[1]!);
    fireEvent.drop(itens[0]!);
    expect(paginas()[0]).toBe("Capa (cópia)");

    await userEvent.click(screen.getByRole("button", { name: "Opções da página Capa (cópia)" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Excluir página" }));
    expect(paginas()).toEqual(inicio);
  });

  it("abre um modelo já salvo e mantém o que não foi mexido", async () => {
    api.obterModelo.mockResolvedValue({ registro: { id: "m9", nome: "Antigo", versao: 3, documento: JSON.parse(JSON.stringify(MODELO_PADRAO)), imagens: {} } });
    api.atualizarModelo.mockImplementation(async (_id, p) => ({ ok: true, registro: { id: "m9", versao: 4, ...p } }));
    abrir("m9");

    await userEvent.type(await screen.findByLabelText("Nome do modelo"), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Salvar modelo" }));

    await waitFor(() => expect(api.atualizarModelo).toHaveBeenCalledOnce());
    expect(api.atualizarModelo.mock.calls[0]![1].documento).toEqual(MODELO_PADRAO);
  });

  it("no cartão do produto oferece foto e selos, e não o índice", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Cartão do produto" }));

    const ferramentas = within(screen.getByRole("toolbar", { name: "Ferramentas" }));
    expect(ferramentas.getByRole("button", { name: "Foto do produto" })).toBeInTheDocument();
    expect(ferramentas.queryByRole("button", { name: "Índice" })).not.toBeInTheDocument();
  });
});

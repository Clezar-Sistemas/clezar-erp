// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  const abrir = () =>
    render(
      <ToastProvider>
        <ConfirmacaoProvider>
          <AtalhosProvider>
            <NavegacaoProvider inicial="estoque/modelos-de-catalogo/novo">
              <EditorDeModelo />
            </NavegacaoProvider>
          </AtalhosProvider>
        </ConfirmacaoProvider>
      </ToastProvider>,
    );

  it("adiciona um texto, arrasta, e salva o modelo com ele", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Texto" }));
    const alvo = screen.getByRole("button", { name: "Texto: Novo texto" });
    const antes = Number((screen.getByLabelText("X (mm)") as HTMLInputElement).value);

    // Alt desliga as guias, para o deslocamento ser exato.
    fireEvent.pointerDown(alvo, { button: 0, clientX: 0, clientY: 0 });
    fireEvent(window, new MouseEvent("pointermove", { clientX: 30, clientY: 0, altKey: true }));
    fireEvent(window, new MouseEvent("pointerup"));
    expect(Number((screen.getByLabelText("X (mm)") as HTMLInputElement).value)).toBeGreaterThan(antes);

    await userEvent.type(screen.getByLabelText("Nome do modelo"), "Varejo");
    await userEvent.click(screen.getByRole("button", { name: "Salvar modelo" }));

    await waitFor(() => expect(api.criarModelo).toHaveBeenCalledOnce());
    const pedido = api.criarModelo.mock.calls[0]![0];
    expect(pedido.nome).toBe("Varejo");
    expect(pedido.documento.paginas[0].elementos.at(-1)).toMatchObject({ tipo: "texto", texto: "Novo texto" });
  });

  it("exclui pelo teclado e desfaz", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Retângulo" }));
    const formas = () => screen.queryAllByRole("button", { name: "Forma" }).length;
    const com = formas();

    fireEvent.keyDown(screen.getByRole("heading", { name: "Editor de modelo de catálogo" }), { key: "Delete" });
    expect(formas()).toBe(com - 1);
    fireEvent.keyDown(screen.getByRole("heading", { name: "Editor de modelo de catálogo" }), { key: "z", ctrlKey: true });
    expect(formas()).toBe(com);
  });

  it("no cartão do produto oferece foto e selos, e não o índice", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Cartão do produto" }));

    expect(screen.getByRole("button", { name: "Foto do produto" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Índice" })).not.toBeInTheDocument();
  });
});

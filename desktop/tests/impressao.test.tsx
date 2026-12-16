// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({ carregarEspelhos: vi.fn(), salvarEspelho: vi.fn(), excluirEspelho: vi.fn() }));
vi.mock("@/shared/impressao/api", () => api);

const { AMOSTRAS } = await import("@/shared/impressao/amostras");
const { abrirImpressao, fecharImpressao } = await import("@/shared/impressao/fila");
const { aplicarEspelho, CONFIG_PADRAO, escolherEspelho, ESPELHO_DO_SISTEMA, lerConfig } = await import("@/shared/impressao/espelho");
const { comoNumero, crc32, montarXlsx } = await import("@/shared/impressao/planilha");
const { VisualizadorDeImpressao } = await import("@/shared/impressao/VisualizadorDeImpressao");
const { resultadoDaImpressao } = await import("../src/main/pdf");

const espelho = (id: string, nome: string, extra: object = {}) => ({ id, nome, padrao: false, versao: 1, config: CONFIG_PADRAO, ...extra });

describe("espelho", () => {
  it("abre o marcado como padrão; sem padrão, o último visto; sem nenhum, o do sistema", () => {
    const a = espelho("a", "A");
    const b = espelho("b", "B");
    expect(escolherEspelho([a, { ...b, padrao: true }], "a").id).toBe("b");
    expect(escolherEspelho([a, b], "b").id).toBe("b");
    expect(escolherEspelho([a, b], "sumiu")).toBe(ESPELHO_DO_SISTEMA);
  });

  it("esconde colunas e campos, e soma o rodapé sem perder o aviso do documento", () => {
    const d = aplicarEspelho(AMOSTRAS.venda, { ...CONFIG_PADRAO, colunasOcultas: ["Preço"], camposOcultos: ["Pagamento"], rodape: "Volte sempre." });
    expect(d.colunas.map((c) => c.titulo)).toEqual(["Produto", "Tamanho", "Qtd.", "Total"]);
    expect(d.linhas[0]).toHaveLength(4);
    expect(d.campos.map(([r]) => r)).toEqual(["Cliente", "Data"]);
    expect(d.rodape).toBe("Este recibo não é documento fiscal.\nVolte sempre.");
  });

  it("completa o que faltar no gravado e limita os números", () => {
    expect(lerConfig('{"papel":"80mm","letra":99,"vias":"duas"}')).toEqual({ ...CONFIG_PADRAO, papel: "80mm", letra: 18 });
    expect(lerConfig("quebrado")).toEqual(CONFIG_PADRAO);
  });
});

describe("planilha", () => {
  it("dinheiro e inteiros viram número; referência com zero à esquerda continua texto", () => {
    expect(comoNumero("R$ 1.234,56")).toEqual({ valor: 1234.56, moeda: true });
    expect(comoNumero("-R$ 5,00")).toEqual({ valor: -5, moeda: true });
    expect(comoNumero("3")).toEqual({ valor: 3, moeda: false });
    expect(comoNumero("007")).toBeNull();
  });

  it("monta um zip com o texto escapado", () => {
    const bytes = montarXlsx([["A & B"]]);
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect(new TextDecoder().decode(bytes)).toContain("A &amp; B");
  });
});

describe("pré-visualização de impressão", () => {
  const impressao = { salvarPdf: vi.fn(), imprimir: vi.fn() };

  beforeEach(() => {
    localStorage.clear();
    api.carregarEspelhos.mockResolvedValue([espelho("a", "Completo"), espelho("b", "Enxuto", { padrao: true, config: { ...CONFIG_PADRAO, colunasOcultas: ["Preço"] } })]);
    impressao.imprimir.mockResolvedValue({ ok: true });
    Object.assign(window, { clezar: { impressao, sessao: { estado: async () => ({ empresaAtivaId: "e1", empresas: [{ id: "e1", nome: "Sono Leve" }] }) } } });
  });

  it("abre no espelho padrão, troca com um clique e imprime o que está à vista", async () => {
    render(
      <ToastProvider>
        <VisualizadorDeImpressao />
      </ToastProvider>,
    );
    act(() => abrirImpressao(AMOSTRAS.venda));

    const folha = await screen.findByRole("region", { name: "Pré-visualização" });
    await waitFor(() => expect(within(folha).queryByRole("columnheader", { name: "Preço" })).not.toBeInTheDocument());
    expect(within(folha).getByText("Sono Leve")).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "Completo" })).not.toBeInTheDocument();
    fireEvent.contextMenu(folha);
    await userEvent.click(screen.getByRole("menuitem", { name: "Completo" }));
    expect(within(folha).getByRole("columnheader", { name: "Preço" })).toBeInTheDocument();

    let noPapel = "";
    impressao.imprimir.mockImplementation(async () => {
      noPapel = document.querySelector(".impressao-de-documento")?.textContent ?? "";
      return { ok: true };
    });
    await userEvent.click(screen.getByRole("button", { name: "Imprimir" }));
    await waitFor(() => expect(noPapel).toContain("Recibo VEN-00001"));
    expect(document.querySelector(".impressao-de-documento")).toBeNull();

    act(() => fecharImpressao());
    expect(screen.queryByRole("region", { name: "Pré-visualização" })).not.toBeInTheDocument();
  });

  it("desistir na janela de impressão do sistema não é erro", () => {
    expect(resultadoDaImpressao(false, "Print job canceled")).toEqual({ ok: false, cancelado: true });
    expect(resultadoDaImpressao(false, "failed")).toMatchObject({ ok: false, erro: expect.any(String) });
  });
});

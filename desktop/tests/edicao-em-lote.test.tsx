// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";

const produtos = vi.hoisted(() => ({ carregarProdutos: vi.fn() }));
const selos = vi.hoisted(() => ({ carregarSelos: vi.fn() }));
const api = vi.hoisted(() => ({ editarProdutosEmLote: vi.fn() }));
vi.mock("@/features/estoque/produtos/api", () => produtos);
vi.mock("@/features/estoque/selos/api", () => selos);
vi.mock("@/features/estoque/edicao-em-lote/api", () => api);
vi.mock("@/features/estoque/categorias/useOpcoesDeCategoria", () => ({ useOpcoesDeCategoria: () => [] }));

const { EditarProdutosEmLote } = await import("@/features/estoque/edicao-em-lote/EditarProdutosEmLote");
const { percentualDe, precoNovo } = await import("@/features/estoque/edicao-em-lote/valores");

const produto = (id: string, referencia: string) => ({ id, referencia, nome: "Pijama", categoria: null, precoVarejo: 50, precoAtacado: 40, ativo: true });

describe("preço na edição em lote", () => {
  it("calcula o novo preço em centavos e recusa percentual incompleto", () => {
    expect(precoNovo(4995, { modo: "aumentar", valor: 0, percentual: "10" })).toBe(5495);
    expect(precoNovo(5000, { modo: "reduzir", valor: 0, percentual: "15" })).toBe(4250);
    expect(precoNovo(5000, { modo: "valor", valor: 6000, percentual: "" })).toBe(6000);
    expect(precoNovo(5000, { modo: "aumentar", valor: 0, percentual: "" })).toBeNull();
    expect(percentualDe({ modo: "reduzir", valor: 0, percentual: "100" })).toBeNull();
  });
});

describe("editar produtos em lote", () => {
  beforeEach(() => {
    produtos.carregarProdutos.mockResolvedValue({ itens: [produto("p1", "R1"), produto("p2", "R2")], total: 2 });
    selos.carregarSelos.mockResolvedValue({ itens: [], total: 0 });
    api.editarProdutosEmLote.mockResolvedValue({ ok: true, alterados: 1 });
  });

  it("mostra o antes e o depois só nos marcados e aplica depois de confirmar", async () => {
    render(
      <ToastProvider>
        <ConfirmacaoProvider>
          <EditarProdutosEmLote />
        </ConfirmacaoProvider>
      </ToastProvider>,
    );

    await userEvent.click(await screen.findByRole("checkbox", { name: "Marcar R1" }));
    await userEvent.click(screen.getByLabelText("Preço de varejo"));
    await userEvent.click(await screen.findByRole("option", { name: "Aumentar em %" }));
    await userEvent.type(screen.getByLabelText("Percentual do preço de varejo"), "10");

    expect(within(screen.getByRole("row", { name: /R1/ })).getByText("R$ 55,00")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /R2/ })).queryByText("R$ 55,00")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Aplicar mudanças" }));
    await userEvent.click(await screen.findByRole("button", { name: "Aplicar" }));

    await waitFor(() => expect(api.editarProdutosEmLote).toHaveBeenCalledOnce());
    expect(api.editarProdutosEmLote).toHaveBeenCalledWith(expect.objectContaining({ produtoIds: ["p1"], precoVarejo: { tipo: "Percentual", valor: 10 }, precoAtacado: null, ativo: null }));
  });
});

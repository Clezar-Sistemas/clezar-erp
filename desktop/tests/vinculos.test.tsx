// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TextoComVinculos } from "@/app/TextoComVinculos";
import { DataGrid } from "@/shared/grid/DataGrid";

const abrir = vi.hoisted(() => vi.fn());
vi.mock("@/app/navegacao", () => ({ useNavegacaoOpcional: () => ({ abrir }), useAbaAtiva: () => true }));

describe("vínculos nas colunas", () => {
  it.each([
    ["Venda VEN-000111", "VEN-000111"],
    ["VENDA VEN-000111", "VEN-000111"],
    ["Cancelamento da venda VEN-000111", "Cancelamento VEN-000111"],
    ["CR-000002 · Venda VEN-000111", "CR-000002 · VEN-000111"],
    ["Compra CMP-000003 · NF 55", "CMP-000003 · NF 55"],
    ["Aluguel de novembro", "Aluguel de novembro"],
  ])("%s aparece como %s", (texto, esperado) => {
    const { container } = render(<TextoComVinculos texto={texto} />);
    expect(container).toHaveTextContent(esperado, { normalizeWhitespace: true });
    expect(container.textContent).toBe(esperado);
  });

  it("o clique abre a consulta do documento, e a lista dele busca pelo número", async () => {
    abrir.mockResolvedValue(true);
    const carregar = vi.fn().mockResolvedValue({ itens: [], total: 0 });
    render(<TextoComVinculos texto="Venda VEN-000111" />);

    await userEvent.click(screen.getByRole("button", { name: "VEN-000111" }));
    expect(abrir).toHaveBeenCalledWith("vendas/vendas");

    // A lista monta depois do pedido, como numa aba nova.
    render(<DataGrid chave="vendas" titulo="Vendas" colunas={[]} carregar={carregar} idDaLinha={() => ""} />);
    await waitFor(() => expect(carregar).toHaveBeenLastCalledWith(expect.objectContaining({ busca: "VEN-000111", filtros: {} }), expect.anything()));
    expect(screen.getByRole("searchbox")).toHaveValue("VEN-000111");
  });
});

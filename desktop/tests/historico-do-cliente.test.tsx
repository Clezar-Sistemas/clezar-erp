// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HistoricoDoCliente } from "@/app/HistoricoDoCliente";

const abrir = vi.fn(async () => true);
const pedirBusca = vi.fn();
const carregarContasAReceber = vi.fn(async () => ({
  total: 1,
  itens: [{ id: "t1", referencia: "CR-000007", status: "Aberto", atrasado: true, vencimento: "2026-12-01", parcela: 1, totalDeParcelas: 2, valor: 50, saldo: 50 }],
}));
const vazia = vi.fn(async (_params: unknown) => ({ total: 0, itens: [] }));

vi.mock("@/app/navegacao", () => ({ useNavegacao: () => ({ abrir }) }));
vi.mock("@/shared/lib/buscaPedida", () => ({ pedirBusca: (...a: unknown[]) => pedirBusca(...a) }));
vi.mock("@/features/vendas/registros/api", () => ({ carregarVendas: (p: unknown) => vazia(p) }));
vi.mock("@/features/encomendas/registros/api", () => ({ carregarEncomendas: (p: unknown) => vazia(p) }));
vi.mock("@/features/financeiro/titulos/api", () => ({ carregarContasAReceber: () => carregarContasAReceber() }));
vi.mock("@/features/vendas/registros/DetalheDaVenda", () => ({ DetalheDaVenda: () => null }));
vi.mock("@/features/encomendas/registros/DetalheDaEncomenda", () => ({ DetalheDaEncomenda: () => null }));
vi.mock("@/features/fichas/registros/DetalheDaFicha", () => ({ DetalheDaFicha: () => null }));

afterEach(cleanup);

describe("histórico do cliente", () => {
  it("lista vendas e encomendas só dele e leva o título à lista filtrada", async () => {
    render(<HistoricoDoCliente clienteId="cli1" />);

    expect(await screen.findByText("Nenhuma venda registrada.")).toBeTruthy();
    expect(vazia).toHaveBeenCalledWith(expect.objectContaining({ filtros: { clienteId: "cli1" } }));

    await userEvent.click(screen.getByRole("tab", { name: "Encomendas" }));
    expect(await screen.findByText("Nenhuma encomenda registrada.")).toBeTruthy();

    await userEvent.click(screen.getByRole("tab", { name: "Títulos" }));
    await userEvent.click(await screen.findByRole("button", { name: /CR-000007/ }));

    expect(abrir).toHaveBeenCalledWith("financeiro/contas-a-receber");
    expect(pedirBusca).toHaveBeenCalledWith("contas-a-receber", "CR-000007");
  });
});

// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ carregarTitulosDaVenda: vi.fn() }));
vi.mock("@/features/vendas/registros/api", () => api);

const { RastrearTitulos } = await import("@/features/vendas/registros/RastrearTitulos");

const titulo = (sobre: object) => ({ id: "t1", referencia: "CR-000001", pessoa: "Ana", parcela: 1, totalDeParcelas: 1, vencimento: "2026-12-10", valor: 100, saldo: 100, status: "Aberto", substituicaoReferencia: null, substituicaoDeOrigemReferencia: null, ...sobre });

describe("rastrear títulos da venda", () => {
  it("mostra cada título com quem deve e o caminho da substituição", async () => {
    api.carregarTitulosDaVenda.mockResolvedValue([
      titulo({ status: "Substituido", substituicaoReferencia: "SUB-000001" }),
      titulo({ id: "t2", referencia: "CR-000002", pessoa: "Stone", substituicaoDeOrigemReferencia: "SUB-000001" }),
    ]);

    render(<RastrearTitulos venda={{ id: "v1", referencia: "VEN-000001" }} aoFechar={vi.fn()} />);

    expect(await screen.findByRole("row", { name: /CR-000001 Ana .*Substituído Trocado em SUB-000001/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /CR-000002 Stone .*A receber Veio de SUB-000001/ })).toBeInTheDocument();
    expect(api.carregarTitulosDaVenda).toHaveBeenCalledWith("v1");
  });
});

// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { faltaFabricarNaFila, montarFila, temParaEntregar } from "@/features/encomendas/painel/fila";
import { resumoDoDia } from "@/features/vendas/painel/VendasDoDia";
import { janelaDoPeriodo, saldoPrevisto } from "@/features/financeiro/painel/periodo";
import type { EncomendaResumo } from "@/features/encomendas/registros/api";

vi.mock("@/app/navegacao", () => ({ useAbas: () => ({ abrir: vi.fn() }) }));
const { Inicio } = await import("@/features/hub/Telas");

const enc = (extra: Partial<EncomendaResumo>) => ({ id: "e", numero: 1, previsaoDeEntrega: "2026-12-01", status: "Aberta", pedidas: 10, fabricadas: 0, entregues: 0, ...extra }) as EncomendaResumo;

describe("fila de produção", () => {
  it("ordena pela previsão (empate pelo número) e tira o que não espera mais", () => {
    const fila = montarFila([
      [enc({ id: "a", numero: 3, previsaoDeEntrega: "2026-12-05" })],
      [enc({ id: "b", numero: 2, previsaoDeEntrega: "2026-12-01", status: "EmProducao" }), enc({ id: "c", numero: 1, previsaoDeEntrega: "2026-12-01", status: "Pronta" })],
      [enc({ id: "x", status: "Entregue" }), enc({ id: "y", status: "Cancelada" })],
    ]);
    expect(fila.map((e) => e.id)).toEqual(["c", "b", "a"]);
  });

  it("sabe quanto falta fabricar e quando já há o que entregar", () => {
    expect(faltaFabricarNaFila({ pedidas: 10, fabricadas: 4 })).toBe(6);
    expect(faltaFabricarNaFila({ pedidas: 10, fabricadas: 12 })).toBe(0);
    expect(temParaEntregar({ fabricadas: 4, entregues: 4 })).toBe(false);
    expect(temParaEntregar({ fabricadas: 4, entregues: 1 })).toBe(true);
  });
});

describe("vendas do dia", () => {
  it("soma só as que valem e arredonda em centavos", () => {
    expect(
      resumoDoDia([
        { status: "Gerada", total: 10.1, pecas: 2 },
        { status: "Gerada", total: 20.2, pecas: 3 },
        { status: "Cancelada", total: 999, pecas: 50 },
      ]),
    ).toEqual({ vendas: 2, pecas: 5, total: 30.3 });
  });
});

describe("leitura do período", () => {
  it("a janela vai de hoje até o último dia e atravessa mês e ano", () => {
    expect(janelaDoPeriodo("2026-11-24", 7)).toEqual({ de: "2026-11-24", ate: "2026-11-30" });
    expect(janelaDoPeriodo("2026-12-28", 7)).toEqual({ de: "2026-12-28", ate: "2027-01-03" });
  });

  it("saldo previsto é o que entra menos o que sai, sem erro de ponto flutuante", () => {
    expect(saldoPrevisto(0.3, 0.1)).toBe(0.2);
    expect(saldoPrevisto(10, 25.5)).toBe(-15.5);
  });
});

describe("abas do Início", () => {
  it("mostra a primeira e troca de painel ao clicar na aba", async () => {
    const estado = { usuarioNome: "Ana", usuarioLogin: "ana", empresas: [{ id: "1", nome: "Empresa" }], empresaAtivaId: "1" } as never;
    render(
      <Inicio
        estado={estado}
        abas={[
          { id: "a", rotulo: "Principal", conteudo: <p>Painel A</p> },
          { id: "b", rotulo: "Produção", conteudo: <p>Painel B</p> },
        ]}
      />,
    );

    expect(screen.getByText("Painel A")).toBeInTheDocument();
    expect(screen.queryByText("Painel B")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Produção" }));
    expect(screen.getByText("Painel B")).toBeInTheDocument();
    expect(screen.queryByText("Painel A")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Produção" })).toHaveAttribute("aria-selected", "true");
  });
});

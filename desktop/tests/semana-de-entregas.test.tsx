// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { horasDaSemana, type EncomendaNoDia } from "@/features/encomendas/calendario/calendario";
import { SemanaDeEntregas } from "@/features/encomendas/calendario/SemanaDeEntregas";

const item = (id: string, hora: string | null) => ({ encomenda: { id, referencia: id, cliente: "Ana", horaDeEntrega: hora }, situacao: "novo" }) as unknown as EncomendaNoDia;

describe("semana de entregas", () => {
  it("mostra o horário comercial, esticado até o que houver fora dele", () => {
    expect(horasDaSemana([])).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(horasDaSemana([item("a", "07:30:00"), item("b", "20:00:00")])).toHaveLength(14);
  });

  it("põe cada encomenda na hora dela e deixa as sem hora à parte", async () => {
    const aoSelecionar = vi.fn();
    render(<SemanaDeEntregas inicio="2026-12-06" hoje="2026-12-09" selecionado="2026-12-09" doDia={new Map([["2026-12-10", [item("ENC-1", "15:30:00"), item("ENC-2", null)]]])} aoSelecionar={aoSelecionar} aoCriar={vi.fn()} />);

    expect(screen.getByRole("row", { name: /^15:00/ })).toHaveTextContent("15:30 ENC-1");
    expect(screen.getByRole("row", { name: /^Sem hora/ })).toHaveTextContent("ENC-2");

    await userEvent.click(screen.getByRole("button", { name: /ENC-1/ }));
    expect(aoSelecionar).toHaveBeenCalledWith("2026-12-10");
  });
});

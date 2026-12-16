// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { horasDaSemana, type EncomendaNoDia } from "@/features/encomendas/calendario/calendario";
import { SemanaDeEntregas } from "@/features/encomendas/calendario/SemanaDeEntregas";

const item = (id: string, hora: string | null) => ({ encomenda: { id, referencia: id, cliente: "Ana", horaDeEntrega: hora }, situacao: "novo" }) as unknown as EncomendaNoDia;

describe("semana de entregas", () => {
  it("mostra o horário comercial, começando antes se houver entrega mais cedo", () => {
    expect(horasDaSemana([])).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(horasDaSemana([item("a", "07:30:00"), item("b", "20:00:00")])).toHaveLength(12);
  });

  it("junta no pós-expediente, no fim, o que é depois das 18h", () => {
    render(<SemanaDeEntregas inicio="2026-12-06" hoje="2026-12-09" selecionado="2026-12-09" doDia={new Map([["2026-12-10", [item("ENC-1", "18:30:00"), item("ENC-2", "22:00:00")]]])} aoSelecionar={vi.fn()} aoAbrir={vi.fn()} aoCriar={vi.fn()} />);

    expect(screen.getByRole("row", { name: /^18:00/ })).toHaveTextContent("ENC-1");
    expect(screen.getAllByRole("row").at(-1)).toHaveTextContent(/^Pós-expediente.*22:00 ENC-2/);
  });

  it("o + fica em cada horário e leva a hora da linha", async () => {
    const aoCriar = vi.fn();
    render(<SemanaDeEntregas inicio="2026-12-06" hoje="2026-12-09" selecionado="2026-12-09" doDia={new Map([["2026-12-10", [item("ENC-1", null)]]])} aoSelecionar={vi.fn()} aoAbrir={vi.fn()} aoCriar={aoCriar} />);

    await userEvent.click(screen.getByRole("button", { name: "Criar em 10/12/2026 às 09:00" }));
    expect(aoCriar).toHaveBeenLastCalledWith("2026-12-10", expect.anything(), "09:00");
    await userEvent.click(screen.getByRole("button", { name: "Criar em 10/12/2026 sem hora" }));
    expect(aoCriar).toHaveBeenLastCalledWith("2026-12-10", expect.anything(), undefined);
  });

  it("põe cada encomenda na hora dela e deixa as sem hora à parte", async () => {
    const aoAbrir = vi.fn();
    render(<SemanaDeEntregas inicio="2026-12-06" hoje="2026-12-09" selecionado="2026-12-09" doDia={new Map([["2026-12-10", [item("ENC-1", "15:30:00"), item("ENC-2", null)]]])} aoSelecionar={vi.fn()} aoAbrir={aoAbrir} aoCriar={vi.fn()} />);

    expect(screen.getByRole("row", { name: /^15:00/ })).toHaveTextContent("15:30 ENC-1");
    expect(screen.getByRole("row", { name: /^Sem hora/ })).toHaveTextContent("ENC-2");

    await userEvent.click(screen.getByRole("button", { name: /ENC-1/ }));
    expect(aoAbrir).toHaveBeenCalledWith("ENC-1");
  });
});

// @vitest-environment jsdom
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CampoDeData } from "@/shared/inputs/CampoDeData";

function Exemplo({ inicial = "", aoMudar }: { inicial?: string; aoMudar?: (v: string) => void }) {
  const [valor, setValor] = useState(inicial);
  return (
    <CampoDeData
      aria-label="Data"
      value={valor}
      onChange={(e) => {
        setValor(e.target.value);
        aoMudar?.(e.target.value);
      }}
    />
  );
}

describe("campo de data", () => {
  it("mostra dd/mm/aaaa e digitar põe as barras sozinho e devolve aaaa-mm-dd quando a data existe", async () => {
    const aoMudar = vi.fn();
    render(<Exemplo inicial="2026-12-09" aoMudar={aoMudar} />);
    expect(screen.getByLabelText("Data")).toHaveValue("09/12/2026");

    await userEvent.clear(screen.getByLabelText("Data"));
    await userEvent.type(screen.getByLabelText("Data"), "31022026");
    expect(aoMudar).not.toHaveBeenLastCalledWith("2026-02-31");
    await userEvent.clear(screen.getByLabelText("Data"));
    await userEvent.type(screen.getByLabelText("Data"), "28022026");
    expect(aoMudar).toHaveBeenLastCalledWith("2026-02-28");
  });

  it("o calendário do ícone escolhe o dia, navega de mês e limpa", async () => {
    const aoMudar = vi.fn();
    render(<Exemplo inicial="2026-12-09" aoMudar={aoMudar} />);

    await userEvent.click(screen.getByRole("button", { name: "Abrir calendário" }));
    const calendario = screen.getByRole("dialog", { name: "Calendário" });
    expect(calendario).toHaveTextContent("dezembro de 2026");

    await userEvent.click(within(calendario).getByRole("button", { name: "Próximo mês" }));
    await userEvent.click(within(calendario).getByRole("button", { name: "15 de janeiro de 2027" }));
    expect(aoMudar).toHaveBeenLastCalledWith("2027-01-15");
    expect(screen.queryByRole("dialog", { name: "Calendário" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Data")).toHaveValue("15/01/2027");

    await userEvent.click(screen.getByRole("button", { name: "Abrir calendário" }));
    await userEvent.click(screen.getByRole("button", { name: "Limpar" }));
    expect(screen.getByLabelText("Data")).toHaveValue("");
  });
});

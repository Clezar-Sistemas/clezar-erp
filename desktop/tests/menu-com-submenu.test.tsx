// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";

describe("menu com grupo de ações", () => {
  it("abre o grupo ao passar o mouse e executa a ação escolhida", async () => {
    const iniciar = vi.fn();
    const aoFechar = vi.fn();
    render(<MenuDeAcoes x={0} y={0} rotulo="Ações" aoFechar={aoFechar} itens={[{ id: "producao", rotulo: "Produção", aoClicar: vi.fn(), filhos: [{ id: "iniciar", rotulo: "Colocar em produção", aoClicar: iniciar }] }]} />);
    expect(screen.queryByRole("menuitem", { name: "Colocar em produção" })).not.toBeInTheDocument();

    await userEvent.hover(screen.getByRole("menuitem", { name: "Produção" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Colocar em produção" }));

    expect(iniciar).toHaveBeenCalledOnce();
    expect(aoFechar).toHaveBeenCalledOnce();
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { Button } from "@/shared/ui/button";

afterEach(cleanup);

test("ocupado diz no próprio botão, sem caixa em cima, e não dispara de novo", async () => {
  const enviar = vi.fn((e: React.FormEvent) => e.preventDefault());
  render(
    <form onSubmit={enviar}>
      <input aria-label="Nome" />
      <Button type="submit" ocupado motivoDesabilitado="Informe o nome.">
        Salvando...
      </Button>
    </form>,
  );

  const botao = screen.getByRole("button", { name: "Salvando..." });
  expect(botao.getAttribute("aria-busy")).toBe("true");
  expect(screen.queryByRole("tooltip")).toBeNull();

  await userEvent.click(botao);
  await userEvent.type(screen.getByLabelText("Nome"), "a{enter}");
  expect(enviar).not.toHaveBeenCalled();
});

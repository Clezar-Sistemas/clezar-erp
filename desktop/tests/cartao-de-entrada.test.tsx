// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CartaoDeEntrada } from "@/shared/ui/CartaoDeEntrada";

function Montado() {
  return (
    <>
      <CartaoDeEntrada>
        <input aria-label="Usuário" autoFocus />
      </CartaoDeEntrada>
      <button type="button">fora</button>
    </>
  );
}

const coruja = () => document.querySelector(".mascote-host");

describe("coruja da tela de entrada", () => {
  it("dorme mesmo com o foco automático e acorda ao clicar no campo", async () => {
    render(<Montado />);
    expect(coruja()).toHaveAttribute("data-estado", "dormindo");

    await userEvent.click(screen.getByLabelText("Usuário"));
    expect(coruja()).toHaveAttribute("data-estado", "acordada");

    await userEvent.click(screen.getByRole("button", { name: "fora" }));
    expect(coruja()).toHaveAttribute("data-estado", "dormindo");
  });

  it("acorda ao digitar e continua acordada se algo foi escrito", async () => {
    render(<Montado />);

    await userEvent.keyboard("ana");
    expect(coruja()).toHaveAttribute("data-estado", "acordada");

    await userEvent.click(screen.getByRole("button", { name: "fora" }));
    expect(coruja()).toHaveAttribute("data-estado", "acordada");
  });
});

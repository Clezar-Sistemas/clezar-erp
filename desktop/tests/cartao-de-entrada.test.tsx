// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CartaoDeEntrada } from "@/shared/ui/CartaoDeEntrada";

const coruja = () => document.querySelector(".mascote-host");

describe("coruja da tela de entrada", () => {
  it("fica sempre acordada", () => {
    render(<CartaoDeEntrada />);
    expect(coruja()).toHaveAttribute("data-estado", "acordada");
  });

  it("aparece trabalhando quando não dá para entrar", () => {
    render(<CartaoDeEntrada manutencao />);
    expect(coruja()).toHaveAttribute("data-estado", "manutencao");
  });
});

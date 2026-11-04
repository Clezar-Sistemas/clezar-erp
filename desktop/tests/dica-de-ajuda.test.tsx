// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { CampoTexto } from "@/shared/form/campos";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

function Formulario({ ajuda }: { ajuda?: string }) {
  const form = useForm({ defaultValues: { custo: "" } });
  return <CampoTexto controle={form.control} nome="custo" rotulo="Custo" ajuda={ajuda} />;
}

describe("texto de apoio em tooltip", () => {
  it("o botão \"i\" explica por tooltip, escondido até passar o mouse ou focar", () => {
    render(<DicaDeAjuda texto="Só para a margem." />);

    const botao = screen.getByRole("button", { name: "Mais informações" });
    const dica = screen.getByRole("tooltip");
    expect(dica).toHaveTextContent("Só para a margem.");
    expect(botao).toHaveAttribute("aria-describedby", dica.id);
    expect(dica).toHaveClass("invisible", "group-hover:visible", "group-focus-within:visible");
  });

  it("a ajuda de um campo vira o \"i\" ao lado do rótulo e a explicação descreve o próprio campo", () => {
    render(<Formulario ajuda="Zerado = não informado." />);

    const campo = screen.getByLabelText("Custo");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Zerado = não informado.");
    expect(campo).toHaveAttribute("aria-describedby", screen.getByRole("tooltip").id);
  });

  it("sem ajuda, não há \"i\"", () => {
    render(<Formulario />);

    expect(screen.queryByRole("button", { name: "Mais informações" })).not.toBeInTheDocument();
  });
});

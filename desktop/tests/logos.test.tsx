// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { logoDaBandeira, logoDoBanco } from "@/shared/logos/logos";
import { Combobox } from "@/shared/ui/combobox";
import { LogoDaBandeira, LogoDoBanco } from "@/shared/ui/LogoDeMarca";

describe("logos de bancos e bandeiras", () => {
  it("acha o logo das bandeiras que têm arquivo", () => {
    for (const b of ["Visa", "Mastercard", "Elo", "Hipercard", "Amex", "Diners"]) expect(logoDaBandeira(b), b).toBeTruthy();
  });

  it("não inventa logo para o que não é marca", () => {
    expect(logoDaBandeira("Qualquer")).toBeUndefined();
    expect(logoDaBandeira("Outras")).toBeUndefined();
  });

  it("acha o logo do banco pelo código e deixa sem logo o que não tem", () => {
    for (const codigo of ["001", "033", "077", "104", "237", "260", "341", "748", "756"]) expect(logoDoBanco(codigo), codigo).toBeTruthy();
    expect(logoDoBanco("999")).toBeUndefined();
  });

  it("a bandeira sem logo não desenha nada, e o banco sem logo desenha o ícone genérico", () => {
    const { container } = render(<LogoDaBandeira bandeira="Qualquer" />);
    expect(container).toBeEmptyDOMElement();
    render(<LogoDoBanco codigo="999" />);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("o logo leva o nome como texto alternativo", () => {
    render(<LogoDoBanco codigo="341" nome="Itaú" />);
    expect(screen.getByRole("img", { name: "Itaú" })).toBeTruthy();
  });

  it("o campo mostra o logo da opção escolhida, e só dela", () => {
    const opcoes = [
      { valor: "a", rotulo: "341 · Itaú", marca: <LogoDoBanco codigo="341" nome="Itaú" /> },
      { valor: "b", rotulo: "999 · Outro", marca: <LogoDoBanco codigo="999" /> },
    ];
    const { rerender } = render(<Combobox valor="a" aoMudar={() => undefined} opcoes={opcoes} />);
    expect(screen.getByRole("img", { name: "Itaú" })).toBeTruthy();
    rerender(<Combobox valor="" aoMudar={() => undefined} opcoes={opcoes} />);
    expect(screen.queryByRole("img", { name: "Itaú" })).toBeNull();
  });
});

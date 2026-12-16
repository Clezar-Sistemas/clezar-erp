// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SegmentadoMultiplo } from "@/shared/ui/SegmentadoMultiplo";

const OPCOES = ["Aberta", "Produção", "Pronta", "Entregue", "Cancelada"].map((v) => ({ valor: v, rotulo: v }));

function montar(inicial: string[]) {
  const aoMudar = vi.fn();
  function Tela() {
    const [valores, setValores] = useState(inicial);
    return (
      <SegmentadoMultiplo
        rotulo="Situação"
        opcoes={OPCOES}
        valores={valores}
        aoMudar={(v) => {
          aoMudar(v);
          setValores(v);
        }}
      />
    );
  }
  render(<Tela />);
  return aoMudar;
}
const pilula = (nome: string) => screen.getByRole("button", { name: nome });
const acesas = () => screen.getAllByRole("button").filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent);

describe("filtro de várias situações", () => {
  it("clique escolhe só uma; Cmd ou Ctrl soma e tira", () => {
    const aoMudar = montar(["Aberta", "Produção"]);

    fireEvent.click(pilula("Entregue"));
    expect(aoMudar).toHaveBeenLastCalledWith(["Entregue"]);
    fireEvent.click(pilula("Aberta"), { metaKey: true });
    expect(aoMudar).toHaveBeenLastCalledWith(["Aberta", "Entregue"]);
    fireEvent.click(pilula("Entregue"), { ctrlKey: true });
    expect(aoMudar).toHaveBeenLastCalledWith(["Aberta"]);
  });

  it("Cmd+Enter liga e desliga pelo teclado", () => {
    const aoMudar = montar(["Aberta"]);

    fireEvent.keyDown(pilula("Pronta"), { key: "Enter", metaKey: true });
    expect(aoMudar).toHaveBeenLastCalledWith(["Aberta", "Pronta"]);
  });

  it("as setas andam entre as pílulas (dando a volta) para marcar várias com Cmd+Enter", () => {
    const aoMudar = montar(["Aberta"]);
    pilula("Aberta").focus();

    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(pilula("Pronta"));
    fireEvent.keyDown(document.activeElement!, { key: "Enter", metaKey: true });
    expect(aoMudar).toHaveBeenLastCalledWith(["Aberta", "Pronta"]);

    fireEvent.keyDown(document.activeElement!, { key: "End" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(pilula("Aberta"));
    expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toEqual([pilula("Aberta")]);
  });

  it("Cmd+setas estica o trecho desde onde começou, encolhe na volta e para na ponta", () => {
    const aoMudar = montar(["Cancelada"]);
    pilula("Pronta").focus();
    const seta = (key: string) => fireEvent.keyDown(document.activeElement!, { key, metaKey: true });

    seta("ArrowRight");
    seta("ArrowRight");
    expect(aoMudar).toHaveBeenLastCalledWith(["Pronta", "Entregue", "Cancelada"]);
    seta("ArrowRight");
    expect(document.activeElement).toBe(pilula("Cancelada"));
    seta("ArrowLeft");
    expect(aoMudar).toHaveBeenLastCalledWith(["Pronta", "Entregue"]);

    // Soltou o Cmd: o próximo trecho começa de onde o foco está.
    fireEvent.keyUp(document.activeElement!, { key: "Meta" });
    seta("ArrowLeft");
    expect(aoMudar).toHaveBeenLastCalledWith(["Pronta", "Entregue"]);
    seta("ArrowLeft");
    expect(aoMudar).toHaveBeenLastCalledWith(["Produção", "Pronta", "Entregue"]);
  });

  it("arrastar de uma a outra escolhe o trecho, e o clique do fim do arrasto não desfaz", () => {
    const aoMudar = montar(["Aberta"]);

    fireEvent.pointerDown(pilula("Pronta"), { button: 0 });
    fireEvent.pointerEnter(pilula("Cancelada"));
    fireEvent.pointerUp(window);
    fireEvent.click(pilula("Cancelada"), { detail: 1 });

    expect(aoMudar).toHaveBeenLastCalledWith(["Pronta", "Entregue", "Cancelada"]);
    expect(acesas()).toEqual(["Pronta", "Entregue", "Cancelada"]);
  });

  it("sem filtro, tudo aceso; marcar todas volta a ficar sem filtro", () => {
    const aoMudar = montar([]);
    expect(acesas()).toHaveLength(5);

    fireEvent.click(pilula("Cancelada"), { metaKey: true });
    expect(acesas()).toEqual(["Aberta", "Produção", "Pronta", "Entregue"]);
    fireEvent.click(pilula("Cancelada"), { metaKey: true });
    expect(aoMudar).toHaveBeenLastCalledWith([]);
  });
});

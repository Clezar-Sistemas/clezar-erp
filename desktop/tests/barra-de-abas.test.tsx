// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BarraDeAbas } from "@/app/BarraDeAbas";

const abas = [
  { id: "1", rota: "inicio" },
  { id: "2", rota: "cadastros/clientes" },
];

function montar() {
  render(<BarraDeAbas abas={abas} ativaId="1" ativar={vi.fn()} fechar={vi.fn()} />);
  return screen.getByRole("tablist");
}

describe("BarraDeAbas: rolagem", () => {
  it("não mostra barra de rolagem", () => {
    expect(montar().className).toContain("[scrollbar-width:none]");
  });

  it("a roda do mouse rola as abas de lado quando elas não cabem, sem rolar a página", () => {
    const faixa = montar();
    Object.defineProperty(faixa, "scrollWidth", { configurable: true, value: 1000 });
    Object.defineProperty(faixa, "clientWidth", { configurable: true, value: 400 });
    faixa.scrollLeft = 0;
    let rolado = 0;
    Object.defineProperty(faixa, "scrollLeft", { configurable: true, get: () => rolado, set: (v: number) => (rolado = v) });
    const evento = new WheelEvent("wheel", { deltaY: 120, cancelable: true, bubbles: true });
    faixa.dispatchEvent(evento);
    expect(rolado).toBe(120);
    expect(evento.defaultPrevented).toBe(true);
  });

  it("quando as abas cabem, a roda não é interceptada", () => {
    const faixa = montar();
    const evento = new WheelEvent("wheel", { deltaY: 120, cancelable: true, bubbles: true });
    fireEvent(faixa, evento);
    expect(evento.defaultPrevented).toBe(false);
  });

  it("a primeira aba (módulo) é fixa: fica grudada no começo da faixa", () => {
    const faixa = montar();
    expect(faixa.firstElementChild).toHaveClass("sticky", "left-0");
    expect(faixa.firstElementChild).toContainElement(screen.getAllByRole("tab")[0]!);
  });

  it("avisa quantas abas estão escondidas no fim quando não cabem", () => {
    const largura = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    const esquerda = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockReturnValue(500);
    const cliente = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    montar();
    expect(screen.getByRole("button", { name: /aba.* escondida/ })).toHaveTextContent("+2");
    largura.mockRestore();
    esquerda.mockRestore();
    cliente.mockRestore();
  });

  it("sem abas escondidas, não mostra o aviso", () => {
    montar();
    expect(screen.queryByRole("button", { name: /escondida/ })).not.toBeInTheDocument();
  });
});

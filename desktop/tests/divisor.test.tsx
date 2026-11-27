// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Divisor, useLarguraAjustavel } from "@/shared/ui/Divisor";

function Colunas({ lado = "esquerda" as "esquerda" | "direita" }) {
  const coluna = useLarguraAjustavel("teste.largura", { padrao: 300, minima: 200, maxima: 400 });
  return <Divisor rotulo="Largura" coluna={coluna} lado={lado} />;
}

const largura = () => Number(screen.getByRole("separator", { name: "Largura" }).getAttribute("aria-valuenow"));
const arrastar = (de: number, ate: number) => {
  fireEvent.pointerDown(screen.getByRole("separator"), { clientX: de });
  fireEvent(window, new MouseEvent("pointermove", { clientX: ate }));
  fireEvent(window, new MouseEvent("pointerup"));
};

describe("divisor de colunas", () => {
  beforeEach(() => {
    // O ambiente de teste não traz localStorage.
    const guardado = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (c: string) => guardado.get(c) ?? null, setItem: (c: string, v: string) => void guardado.set(c, v), clear: () => guardado.clear() });
  });

  it("arrasta, respeita os limites e volta ao padrão no duplo clique", () => {
    render(<Colunas />);
    arrastar(100, 140);
    expect(largura()).toBe(340);
    arrastar(100, 900);
    expect(largura()).toBe(400);
    fireEvent.doubleClick(screen.getByRole("separator"));
    expect(largura()).toBe(300);
  });

  it("na coluna da direita o sentido é o contrário, também pelo teclado", () => {
    render(<Colunas lado="direita" />);
    arrastar(100, 60);
    expect(largura()).toBe(340);
    fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowRight" });
    expect(largura()).toBe(324);
  });

  it("lembra a largura escolhida", () => {
    const { unmount } = render(<Colunas />);
    arrastar(100, 150);
    unmount();
    render(<Colunas />);
    expect(largura()).toBe(350);
  });
});

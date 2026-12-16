// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MapaDoEndereco } from "@/shared/ui/MapaDoEndereco";

const montar = () => {
  const { container } = render(<MapaDoEndereco latitude={-27.1} longitude={-52.6} />);
  return {
    mapa: screen.getByRole("img", { name: "Mapa com a localização do endereço" }),
    nivel: () => container.querySelector("img")!.getAttribute("src")!.match(/\.org\/(\d+)\//)![1],
  };
};

describe("roda sobre o mapa", () => {
  it("a rolagem comum passa direto para a tela, sem mexer no zoom", () => {
    const { mapa, nivel } = montar();
    const antes = nivel();

    // `fireEvent` devolve falso quando o evento foi segurado (preventDefault).
    expect(fireEvent.wheel(mapa, { deltaY: -100 })).toBe(true);
    expect(nivel()).toBe(antes);
  });

  it("com Ctrl (ou a pinça do touchpad) dá zoom e segura o evento", () => {
    const { mapa, nivel } = montar();
    const antes = Number(nivel());

    expect(fireEvent.wheel(mapa, { deltaY: -100, ctrlKey: true })).toBe(false);
    expect(Number(nivel())).toBe(antes + 1);
  });

  it("no Mac, Cmd + rolagem também dá zoom", () => {
    const { mapa, nivel } = montar();
    const antes = Number(nivel());

    expect(fireEvent.wheel(mapa, { deltaY: -100, metaKey: true })).toBe(false);
    expect(Number(nivel())).toBe(antes + 1);
  });

  it("os passos miúdos da pinça se somam até valer um nível", () => {
    const { mapa, nivel } = montar();
    const antes = Number(nivel());

    fireEvent.wheel(mapa, { deltaY: 12, ctrlKey: true });
    expect(Number(nivel())).toBe(antes);
    fireEvent.wheel(mapa, { deltaY: 12, ctrlKey: true });
    fireEvent.wheel(mapa, { deltaY: 12, ctrlKey: true });
    expect(Number(nivel())).toBe(antes - 1);
  });
});

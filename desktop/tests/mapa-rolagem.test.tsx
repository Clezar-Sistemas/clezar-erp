// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MapaDoEndereco } from "@/shared/ui/MapaDoEndereco";

describe("roda do mouse sobre o mapa", () => {
  it("dá zoom no mapa e não deixa a tela rolar", () => {
    render(<MapaDoEndereco latitude={-27.1} longitude={-52.6} />);

    // `fireEvent` devolve falso quando o evento foi segurado (preventDefault).
    expect(fireEvent.wheel(screen.getByRole("img", { name: "Mapa com a localização do endereço" }), { deltaY: -100 })).toBe(false);
  });
});

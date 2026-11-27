import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/renderer/src/styles/global.css", "utf8");
const app = readFileSync("src/renderer/src/app/App.tsx", "utf8");

describe("rolagem do app", () => {
  it("a página nunca rola: html e body ficam com overflow escondido (rolam só as áreas de dentro)", () => {
    expect(css).toMatch(/html,\s*body\s*\{[^}]*overflow:\s*hidden/);
  });

  it("a área de rolagem de cada aba é posicionada, para que campos escondidos (sr-only) nela rolem junto e não vazem para a página", () => {
    expect(app).toMatch(/className="relative h-full overflow-auto [^"]*bg-fundo-suave"/);
  });

  it("a barra de rolagem reserva seu espaço (gutter estável): abrir uma seção não empurra o conteúdo para o lado", () => {
    expect(app).toContain("[scrollbar-gutter:stable]");
  });
});

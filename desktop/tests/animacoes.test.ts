// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pausarEmSegundoPlano } from "@/app/pausarEmSegundoPlano";

const ESTILOS = join(__dirname, "../src/renderer/src/styles");
/** Repetem sem fim porque mostram algo em andamento e somem quando termina. */
const INDICADORES = [".barra-atualizando::after"];

describe("animações", () => {
  // Animação de enfeite em repetição infinita já levou o app a mais de 50% de CPU parado.
  it("só repetem sem fim no hover ou enquanto algo está em andamento", () => {
    const infinitas = readdirSync(ESTILOS)
      .filter((arquivo) => arquivo.endsWith(".css"))
      .flatMap((arquivo) => [...readFileSync(join(ESTILOS, arquivo), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)])
      .filter(([, , corpo]) => /animation[^;]*\binfinite\b/.test(corpo!))
      .map(([, seletor]) => seletor!.trim())
      .filter((seletor) => !INDICADORES.includes(seletor) && !seletor.split(/,(?![^(]*\))/).every((parte) => parte.includes(":hover")));
    expect(infinitas).toEqual([]);
  });

  it("marca a página enquanto a janela está em segundo plano", () => {
    const desfazer = pausarEmSegundoPlano();
    window.dispatchEvent(new Event("blur"));
    expect(document.documentElement.hasAttribute("data-em-segundo-plano")).toBe(true);
    window.dispatchEvent(new Event("focus"));
    expect(document.documentElement.hasAttribute("data-em-segundo-plano")).toBe(false);
    desfazer();
  });
});

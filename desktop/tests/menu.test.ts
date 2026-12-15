import { describe, expect, it } from "vitest";
import { modeloDoMenu } from "../src/main/menu";

const rotulos = (desenvolvimento: boolean) =>
  modeloDoMenu("ClezarERP", desenvolvimento).flatMap((menu) => [menu.label, ...(menu.submenu as { label?: string; type?: string }[]).filter((i) => i.type !== "separator").map((i) => i.label)]);

describe("menu do macOS", () => {
  it("é todo em português, com o Sobre no nome do app", () => {
    const todos = rotulos(false);
    expect(todos.every(Boolean)).toBe(true);
    expect(todos).toEqual(expect.arrayContaining(["Sobre o ClezarERP", "Editar", "Visualizar", "Janela", "Copiar", "Colar"]));
  });

  it("recarregar e ferramentas só existem em desenvolvimento", () => {
    expect(rotulos(false)).not.toContain("Ferramentas do Desenvolvedor");
    expect(rotulos(true)).toContain("Ferramentas do Desenvolvedor");
  });
});

import { describe, expect, it } from "vitest";
import { MODULOS, moduloDaRota, tituloDaRota } from "@/app/modulos";

describe("cadastro de empresa nas Configurações", () => {
  it("fica nos cadastros das Configurações, com os títulos das abas", () => {
    const configuracoes = MODULOS.find((m) => m.id === "empresa")!;
    expect(configuracoes.frentes?.cadastros?.map((i) => i.rotulo)).toEqual(["Cadastro de empresa", "Espelhos de impressão", "Modelos de catálogo"]);
    expect(moduloDaRota("empresa/modelos-de-catalogo/novo")?.id).toBe("empresa");
    expect(moduloDaRota("empresa/empresas/1/editar")?.id).toBe("empresa");
    expect(tituloDaRota("empresa/empresas")).toBe("Minhas empresas");
    expect(tituloDaRota("empresa/empresas/1/editar")).toBe("Cadastro de empresa");
  });
});

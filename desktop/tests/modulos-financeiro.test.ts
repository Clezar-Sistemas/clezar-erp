import { describe, expect, it } from "vitest";
import { MODULOS, tituloDaRota } from "@/app/modulos";

describe("menu do Financeiro", () => {
  const financeiro = MODULOS.find((m) => m.id === "financeiro")!;

  it("as operações são lançar conta a receber e conta a pagar", () => {
    expect(financeiro.frentes?.operacoes?.map((i) => i.rotulo)).toEqual(["Novo contas a receber", "Novo contas a pagar"]);
  });

  it("as listas de contas a receber e a pagar ficam em registros e consultas, antes dos saldos e do extrato", () => {
    const registros = financeiro.frentes?.registros?.map((i) => i.rotulo) ?? [];
    expect(registros.slice(0, 2)).toEqual(["Contas a receber", "Contas a pagar"]);
    expect(registros).toContain("Conciliação bancária");
  });

  it("cada rota tem o seu título de aba", () => {
    expect(tituloDaRota("financeiro/contas-a-receber")).toBe("Contas a receber");
    expect(tituloDaRota("financeiro/contas-a-receber/novo")).toBe("Novo contas a receber");
    expect(tituloDaRota("financeiro/contas-a-pagar/novo")).toBe("Novo contas a pagar");
  });
});

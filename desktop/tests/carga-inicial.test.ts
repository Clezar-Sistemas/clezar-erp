import { describe, expect, it } from "vitest";
import { CARGAS, linhasDoModelo } from "@/features/carga-inicial/tipos";

describe("planilhas modelo da carga inicial", () => {
  it("têm o exemplo alinhado às colunas", () => {
    for (const carga of CARGAS) {
      const [colunas, exemplo] = linhasDoModelo(carga) as [string[], string[]];
      expect(exemplo).toHaveLength(colunas.length);
      expect(carga.exemplo.length).toBeLessThanOrEqual(colunas.length);
    }
    const [colunas, exemplo] = linhasDoModelo(CARGAS.find((c) => c.tipo === "Encomendas")!) as [string[], string[]];
    expect(exemplo[colunas.indexOf("meio_do_sinal")]).toBe("PIX");
  });
});

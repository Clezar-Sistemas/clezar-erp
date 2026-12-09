import { describe, expect, it } from "vitest";
import { anotar, itensContados, resumoDaContagem } from "@/features/estoque/inventario/contagem";

describe("contagem do inventário", () => {
  it("guarda o saldo visto, ignora o que não é número e esquece o que se apaga", () => {
    let contagem = anotar({}, "a", "7x", 10);
    contagem = anotar(contagem, "b", "5", 5);
    contagem = anotar(contagem, "c", "3", 1);
    contagem = anotar(contagem, "c", "", 1);

    expect(itensContados(contagem)).toEqual([
      { skuId: "a", contado: 7, saldoVisto: 10 },
      { skuId: "b", contado: 5, saldoVisto: 5 },
    ]);
    expect(resumoDaContagem(contagem)).toEqual({ contados: 2, diferentes: 1, aMais: 0, aMenos: 3 });
  });
});

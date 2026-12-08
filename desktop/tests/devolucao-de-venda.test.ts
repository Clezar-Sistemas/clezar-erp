import { describe, expect, it } from "vitest";
import { contaDaDevolucao, valorDevolvido } from "@/features/vendas/registros/valores";

const item = { id: "i1", quantidade: 3, devolvida: 0, total: 150 };
const venda = { subtotal: 150, total: 140, itens: [item], devolucoes: [] } as unknown as Parameters<typeof valorDevolvido>[0];

describe("devolução de venda", () => {
  it("reparte o desconto da venda no valor de cada peça", () => {
    expect(valorDevolvido(venda, { i1: 1 })).toBe(4667);
  });

  it("voltando tudo, fecha com o total", () => {
    expect(valorDevolvido(venda, { i1: 3 })).toBe(14000);
  });

  it("paga a troca antes de abater e devolver", () => {
    expect(contaDaDevolucao(5000, 3000, 1500)).toEqual({ aPagar: 0, abatido: 1500, emDinheiro: 500 });
    expect(contaDaDevolucao(5000, 8000, 1500)).toEqual({ aPagar: 3000, abatido: 0, emDinheiro: 0 });
  });
});

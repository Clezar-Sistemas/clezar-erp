import { describe, expect, it } from "vitest";
import { avisosDeSaldo } from "@/shared/pdv/saldo";

const linha = (quantidade: number, saldo = 5) => ({ chave: "k1", referencia: "R1", nome: "Pijama longo", tamanho: "P", saldo, quantidade });

describe("avisosDeSaldo", () => {
  it("avisa só a linha que acabou de passar do saldo, em frase que o usuário entende", () => {
    expect(avisosDeSaldo([], [linha(8)], false)).toEqual(["R1 com só 5 em estoque no tamanho P.\nReduza para 5 ou menos para registrar."]);
  });

  it("com saldo negativo permitido, diz que o estoque vai ficar negativo", () => {
    expect(avisosDeSaldo([], [linha(8)], true)).toEqual(["R1 com só 5 em estoque no tamanho P.\nO estoque ficará em -3."]);
    expect(avisosDeSaldo([], [linha(1, 0)], true)).toEqual(["R1 sem estoque no tamanho P.\nO estoque ficará em -1."]);
  });

  it("sem estoque nenhum, diz que não há estoque", () => {
    expect(avisosDeSaldo([], [linha(1, 0)], false)[0]).toBe("R1 sem estoque no tamanho P.\nNão é possível registrar.");
  });

  it.each([
    ["Referencia", "R1 sem estoque"],
    ["Descricao", "Pijama longo sem estoque"],
    ["Nenhuma", "Produto sem estoque"],
  ] as const)("identifica o produto conforme o parâmetro: %s", (identificacao, inicio) => {
    expect(avisosDeSaldo([], [linha(1, 0)], true, identificacao)[0]).toBe(`${inicio} no tamanho P.\nO estoque ficará em -1.`);
  });

  it("não repete o aviso de linha que já estava acima do saldo e não mudou, nem avisa quem está dentro do saldo", () => {
    expect(avisosDeSaldo([linha(8)], [linha(8)], false)).toEqual([]);
    expect(avisosDeSaldo([], [linha(5)], false)).toEqual([]);
  });
});

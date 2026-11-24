import { describe, expect, it } from "vitest";
import { avisosDeSaldo } from "@/shared/pdv/saldo";

const linha = (quantidade: number, saldo = 5) => ({ chave: "k1", referencia: "R1", tamanho: "P", saldo, quantidade });

describe("avisosDeSaldo", () => {
  it("avisa só a linha que acabou de passar do saldo, em frase que o usuário entende", () => {
    expect(avisosDeSaldo([], [linha(8)], false)).toEqual(["R1, tamanho P: restam só 5 em estoque e você pediu 8. Reduza para 5 ou menos para poder registrar."]);
  });

  it("com saldo negativo permitido, diz que o estoque vai ficar negativo", () => {
    expect(avisosDeSaldo([], [linha(8)], true)[0]).toContain("A venda sai, mas o estoque fica em -3.");
  });

  it("sem estoque nenhum, diz que não há estoque", () => {
    expect(avisosDeSaldo([], [linha(1, 0)], false)[0]).toContain("R1, tamanho P está sem estoque");
  });

  it("não repete o aviso de linha que já estava acima do saldo e não mudou, nem avisa quem está dentro do saldo", () => {
    expect(avisosDeSaldo([linha(8)], [linha(8)], false)).toEqual([]);
    expect(avisosDeSaldo([], [linha(5)], false)).toEqual([]);
  });
});

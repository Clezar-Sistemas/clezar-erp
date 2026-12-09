import { describe, expect, it } from "vitest";
import { comAsDaFicha, linhasDaFicha } from "@/features/fichas/registros/valores";
import { linhasDaEncomenda } from "@/features/encomendas/registros/valores";
import type { Ficha } from "@/features/fichas/registros/api";
import type { Encomenda } from "@/features/encomendas/registros/api";

const ficha = { itens: [{ id: "i1", skuId: "s1", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "P", enviada: 3, precoUnitario: 40.5 }] } as unknown as Ficha;

describe("editar a ficha", () => {
  it("traz as peças ao carrinho com o preço combinado, sem acusar falta de saldo", () => {
    expect(linhasDaFicha(ficha)).toMatchObject([{ skuId: "s1", quantidade: 3, saldo: 3, preco: 4050 }]);
  });

  it("conta como disponível o que a própria ficha já levou", () => {
    const produto = { produtoId: "p1", tamanhos: [{ skuId: "s1", tamanho: "P", saldo: 2 }, { skuId: "s2", tamanho: "M", saldo: 1 }] } as never;

    expect(comAsDaFicha(produto, ficha).tamanhos.map((t) => Number(t.saldo))).toEqual([5, 1]);
  });
});

describe("editar a encomenda", () => {
  it("traz as peças com o preço e de onde saem", () => {
    const encomenda = { itens: [{ id: "i1", skuId: "s1", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "P", solicitada: 4, precoUnitario: 50, doEstoque: true }] } as unknown as Encomenda;

    expect(linhasDaEncomenda(encomenda)).toMatchObject([{ quantidade: 4, preco: 5000, doEstoque: true, saldo: 4 }]);
  });
});

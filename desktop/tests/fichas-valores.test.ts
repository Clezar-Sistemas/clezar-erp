import { describe, expect, it } from "vitest";
import { MODULOS, tipoDaRota, tituloDaRota } from "@/app/modulos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { pagamentoEmBranco } from "@/shared/pdv/tipos";
import {
  adicionarAFicha,
  comissaoDoTexto,
  montarPedidoDeAcerto,
  montarPedidoDeFicha,
  quantidadeDoAcerto,
  resumoDoAcerto,
  sobraDoItem,
  totalDaFicha,
} from "@/features/fichas/registros/valores";

const pijama: ProdutoParaPdv = {
  produtoId: "p1",
  referencia: "R1",
  nome: "Pijama",
  imagemUrl: null,
  precoVarejo: 50,
  precoAtacado: 40,
  tamanhos: [
    { skuId: "s-p", tamanho: "P", saldo: 10 },
    { skuId: "s-m", tamanho: "M", saldo: 2 },
  ],
};

const ficha = {
  comissaoPercentual: 10,
  itens: [
    { id: "i1", saldo: 6, precoUnitario: 40 },
    { id: "i2", saldo: 4, precoUnitario: 40 },
  ],
};

describe("carrinho da ficha", () => {
  it("o preço é o de atacado, só entram os tamanhos com quantidade, e o mesmo tamanho soma", () => {
    const um = adicionarAFicha([], pijama, { P: 2, M: 0 });
    const dois = adicionarAFicha(um, pijama, { P: 3, M: 1 });

    expect(um).toHaveLength(1);
    expect(um[0]).toMatchObject({ skuId: "s-p", quantidade: 2, preco: 4000, saldo: 10 });
    expect(dois.map((l) => [l.tamanho, l.quantidade])).toEqual([["P", 5], ["M", 1]]);
    expect(totalDaFicha(dois)).toEqual({ pecas: 6, valor: 24000 });
  });

  it("lê a comissão à brasileira: de 0 a 100, até 2 casas, vazio é zero", () => {
    expect(comissaoDoTexto("")).toBe(0);
    expect(comissaoDoTexto("10")).toBe(10);
    expect(comissaoDoTexto("7,5")).toBe(7.5);
    expect(comissaoDoTexto("100")).toBe(100);
    expect(comissaoDoTexto("100,5")).toBeNaN();
    expect(comissaoDoTexto("1,555")).toBeNaN();
  });

  it("monta o pedido de envio", () => {
    const pedido = montarPedidoDeFicha({ revendedorId: "r1", dataDeEnvio: "2026-11-16", prazoDeAcerto: "", comissao: "10", carrinho: adicionarAFicha([], pijama, { P: 2 }), observacao: " " });

    expect(pedido).toEqual({ revendedorId: "r1", dataDeEnvio: "2026-11-16", prazoDeAcerto: null, comissaoPercentual: 10, itens: [{ skuId: "s-p", quantidade: 2 }], observacao: null });
  });
});

describe("acerto da ficha", () => {
  it("o resumo soma o vendido pelo preço da ficha, tira a comissão e diz quanto fica com o revendedor", () => {
    const resumo = resumoDoAcerto(ficha, [
      { itemDeFichaId: "i1", vendida: "3", devolvida: "2" },
      { itemDeFichaId: "i2", vendida: "", devolvida: "1" },
    ]);

    expect(resumo).toEqual({ vendidas: 3, devolvidas: 3, mantidas: 4, bruto: 12000, comissao: 1200, total: 10800 });
  });

  it("arredonda a comissão por item, como o servidor", () => {
    const resumo = resumoDoAcerto({ comissaoPercentual: 7.5, itens: [{ id: "i1", saldo: 5, precoUnitario: 10.01 }] }, [{ itemDeFichaId: "i1", vendida: "3", devolvida: "" }]);

    // 3 × 10,01 = 30,03; 7,5% = 2,25225 → 2,25.
    expect(resumo).toMatchObject({ bruto: 3003, comissao: 225, total: 2778 });
  });

  it("a sobra de cada item some quando vendida mais devolvida passa do saldo", () => {
    expect(sobraDoItem({ saldo: 6 }, { itemDeFichaId: "i1", vendida: "3", devolvida: "2" })).toBe(1);
    expect(sobraDoItem({ saldo: 6 }, { itemDeFichaId: "i1", vendida: "5", devolvida: "2" })).toBeNaN();
    expect(sobraDoItem({ saldo: 6 }, { itemDeFichaId: "i1", vendida: "", devolvida: "" })).toBe(6);
    expect(quantidadeDoAcerto("abc")).toBeNaN();
  });

  it("monta o pedido só com o que mudou, o restante com vencimento e a nova ficha", () => {
    const pedido = montarPedidoDeAcerto({
      data: "2026-11-16",
      linhas: [
        { itemDeFichaId: "i1", vendida: "3", devolvida: "2" },
        { itemDeFichaId: "i2", vendida: "", devolvida: "" },
      ],
      pagamentos: [{ ...pagamentoEmBranco(5000), meioId: "m1" }],
      vencimentoDoRestante: "2026-12-20",
      meiosComParcelas: new Set(),
      meiosDeCartao: new Set(),
      observacao: "",
      novaFicha: { prazoDeAcerto: "", comissao: "", carrinho: adicionarAFicha([], pijama, { M: 1 }) },
    });

    expect(pedido.itens).toEqual([{ itemDeFichaId: "i1", vendida: 3, devolvida: 2 }]);
    expect(pedido.pagamentos).toEqual([{ meioDePagamentoId: "m1", valor: "50.00", parcelas: 1, bandeira: null, primeiroVencimento: null }]);
    expect(pedido.vencimentoDoRestante).toBe("2026-12-20");
    expect(pedido.novaFicha).toEqual({ prazoDeAcerto: null, comissaoPercentual: null, itens: [{ skuId: "s-m", quantidade: 1 }] });
  });
});

describe("Fichas no menu", () => {
  const fichas = MODULOS.find((m) => m.id === "fichas")!;

  it("tem a nova ficha nas operações, a lista nos registros e o relatório por revendedor", () => {
    expect(fichas.frentes?.operacoes?.map((i) => i.id)).toEqual(["fichas/fichas/nova"]);
    expect(fichas.frentes?.registros?.map((i) => i.id)).toEqual(["fichas/fichas"]);
    expect(MODULOS.find((m) => m.id === "relatorios")?.frentes?.relatorios?.map((i) => i.id)).toContain("relatorios/fichas-em-aberto");
  });

  it("dá título às abas e junta nova ficha e ficha aberta na mesma aba", () => {
    expect(tituloDaRota("fichas/fichas")).toBe("Fichas");
    expect(tituloDaRota("fichas/fichas/nova")).toBe("Nova ficha");
    expect(tituloDaRota("relatorios/fichas-em-aberto")).toBe("Fichas em aberto por revendedor");
    expect(tipoDaRota("fichas/fichas/nova")).toBe(tipoDaRota("fichas/fichas/abc"));
  });
});

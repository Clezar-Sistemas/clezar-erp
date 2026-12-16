import { describe, expect, it } from "vitest";
import { MODULOS, tipoDaRota, tituloDaRota } from "@/app/modulos";
import type { ProdutoParaVenda } from "@/features/vendas/registros/api";
import {
  adicionarAoCarrinho,
  linhasSemSaldo,
  montarPedido,
  pagamentoEmBranco,
  reprecificar,
  restanteDosPagamentos,
  totaisDaVenda,
  totalDaLinha,
  type DadosDaVenda,
} from "@/features/vendas/registros/valores";

const pijama: ProdutoParaVenda = {
  produtoId: "p1",
  referencia: "R1",
  nome: "Pijama",
  imagemUrl: null,
  precoVarejo: 50,
  precoAtacado: 40,
  tamanhos: [
    { skuId: "s-p", tamanho: "P", saldo: 10, reservado: 0, precoVarejo: 50, precoAtacado: 40 },
    { skuId: "s-m", tamanho: "M", saldo: 2, reservado: 0, precoVarejo: 55, precoAtacado: 40 },
  ],
};

describe("carrinho da venda", () => {
  it("põe só os tamanhos com quantidade, com o preço do tipo da venda", () => {
    const carrinho = adicionarAoCarrinho([], pijama, { P: 2, M: 0 }, "Varejo");

    expect(carrinho).toHaveLength(1);
    expect(carrinho[0]).toMatchObject({ skuId: "s-p", tamanho: "P", quantidade: 2, preco: 5000, precoVarejo: 5000, precoAtacado: 4000, saldo: 10, desconto: 0, precoManual: false });
    expect(adicionarAoCarrinho([], pijama, { P: 1 }, "Atacado")[0]!.preco).toBe(4000);
  });

  it("usa o preço do tamanho quando ele tem um próprio", () => {
    const m = adicionarAoCarrinho([], pijama, { M: 1 }, "Varejo")[0]!;

    expect(m).toMatchObject({ preco: 5500, precoVarejo: 5500, precoAtacado: 4000 });
  });

  it("o mesmo tamanho do mesmo produto soma na linha que já existe", () => {
    const um = adicionarAoCarrinho([], pijama, { P: 2 }, "Varejo");

    const dois = adicionarAoCarrinho(um, pijama, { P: 3, M: 1 }, "Varejo");

    expect(dois.map((l) => [l.tamanho, l.quantidade])).toEqual([["P", 5], ["M", 1]]);
  });

  it("totaliza em centavos: itens com desconto, desconto da venda e peças", () => {
    let carrinho = adicionarAoCarrinho([], pijama, { P: 2, M: 1 }, "Varejo");
    carrinho = carrinho.map((l) => (l.tamanho === "M" ? { ...l, preco: 4500, desconto: 500, precoManual: true } : l));

    expect(totalDaLinha(carrinho[1]!)).toBe(4000);
    expect(totaisDaVenda(carrinho, 1000)).toEqual({ subtotal: 14000, total: 13000, pecas: 3 });
  });

  it("trocar o tipo reprecifica, menos o preço que a pessoa digitou à mão", () => {
    let carrinho = adicionarAoCarrinho([], pijama, { P: 1, M: 1 }, "Varejo");
    carrinho = carrinho.map((l) => (l.tamanho === "M" ? { ...l, preco: 4800, precoManual: true } : l));

    const atacado = reprecificar(carrinho, "Atacado");

    expect(atacado.map((l) => l.preco)).toEqual([4000, 4800]);
  });

  it("avisa as linhas que passam do saldo mostrado", () => {
    const carrinho = adicionarAoCarrinho([], pijama, { P: 3, M: 3 }, "Varejo");

    expect(linhasSemSaldo(carrinho).map((l) => l.tamanho)).toEqual(["M"]);
  });
});

describe("pagamentos da venda", () => {
  it("mostra quanto falta (positivo) ou sobra (negativo)", () => {
    const p = (valor: number) => ({ ...pagamentoEmBranco(valor), meioId: "m" });

    expect(restanteDosPagamentos(10000, [p(4000), p(6000)])).toBe(0);
    expect(restanteDosPagamentos(10000, [p(4000)])).toBe(6000);
    expect(restanteDosPagamentos(10000, [p(11000)])).toBe(-1000);
  });
});

describe("pedido de venda", () => {
  const base = (): DadosDaVenda => ({
    clienteId: null,
    data: "2026-11-16",
    origem: "Balcao",
    tipoDePreco: "Varejo",
    carrinho: adicionarAoCarrinho([], pijama, { P: 2 }, "Varejo"),
    descontoDaVenda: 0,
    pagamentos: [{ ...pagamentoEmBranco(10000), meioId: "credito", parcelas: "3", bandeira: "Visa" }],
    observacao: "  ",
    meiosComParcelas: new Set(["credito"]),
    meiosDeCartao: new Set(["credito"]),
  });

  it("manda o preço de cada item, parcelas e bandeira só de quem aceita, e a observação vazia como nula", () => {
    const pedido = montarPedido(base());

    expect(pedido.itens).toEqual([{ skuId: "s-p", quantidade: 2, precoUnitario: "50.00", desconto: "0.00" }]);
    expect(pedido.pagamentos).toEqual([{ meioDePagamentoId: "credito", valor: "100.00", parcelas: 3, bandeira: "Visa", primeiroVencimento: null }]);
    expect(pedido.observacao).toBeNull();
    expect(pedido.clienteId).toBeNull();
  });

  it("meio que não parcela vai com 1 parcela e sem bandeira", () => {
    const pedido = montarPedido({ ...base(), meiosComParcelas: new Set(), meiosDeCartao: new Set() });

    expect(pedido.pagamentos[0]).toMatchObject({ parcelas: 1, bandeira: null });
  });
});

describe("Vendas no menu", () => {
  const vendas = MODULOS.find((m) => m.id === "vendas")!;

  it("tem o cadastro de clientes, a nova venda nas operações, a lista nos registros e o relatório", () => {
    expect(vendas.frentes?.cadastros?.map((i) => i.id)).toEqual(["cadastros/clientes"]);
    expect(vendas.frentes?.operacoes?.map((i) => i.id)).toEqual(["vendas/vendas/nova", "vendas/entregar-encomenda"]);
    expect(vendas.frentes?.registros?.map((i) => i.id)).toEqual(["vendas/vendas"]);
    expect(MODULOS.find((m) => m.id === "relatorios")?.frentes?.relatorios?.map((i) => i.id)).toContain("relatorios/vendas-por-produto");
  });

  it("dá título às abas e junta nova venda e venda aberta na mesma aba", () => {
    expect(tituloDaRota("vendas/vendas")).toBe("Vendas");
    expect(tituloDaRota("vendas/vendas/nova")).toBe("Nova venda");
    expect(tituloDaRota("vendas/configuracao")).toBe("Parametrizar vendas");
    expect(tipoDaRota("vendas/vendas/nova")).toBe(tipoDaRota("vendas/vendas/abc"));
  });
});

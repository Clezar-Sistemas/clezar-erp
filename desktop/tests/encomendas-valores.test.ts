import { describe, expect, it } from "vitest";
import { MODULOS, tipoDaRota, tituloDaRota } from "@/app/modulos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { pagamentoEmBranco } from "@/shared/pdv/tipos";
import {
  adicionarAoPedido,
  faltaFabricar,
  montarPedidoDeEncomenda,
  montarPedidoDeEntrega,
  producaoDigitada,
  quantidadeDigitada,
  recebiveisQueAcompanham,
  totalDoPedido,
  adicionarSobMedida,
} from "@/features/encomendas/registros/valores";

const pijama: ProdutoParaPdv = {
  produtoId: "p1",
  referencia: "R1",
  nome: "Pijama",
  imagemUrl: null,
  precoVarejo: 50,
  precoAtacado: 40,
  tamanhos: [
    { skuId: "s-p", tamanho: "P", saldo: 0 },
    { skuId: "s-m", tamanho: "M", saldo: 0 },
  ],
};

const recebiveis = (...valores: [number, string][]) => valores.map(([valor, status], i) => ({ tituloId: `t${i}`, referencia: `CR-${i}`, meio: null, parcela: 1, totalDeParcelas: 1, vencimento: "2026-12-01", valor, valorBaixado: 0, status, origem: "Encomenda" }));

describe("pedido da encomenda", () => {
  it("o preço de partida é o de varejo, só entram os tamanhos com quantidade e o mesmo tamanho soma", () => {
    const um = adicionarAoPedido([], pijama, { P: 3, M: 0 });
    const dois = adicionarAoPedido(um, pijama, { P: 1, M: 2 });

    expect(um[0]).toMatchObject({ skuId: "s-p", quantidade: 3, preco: 5000 });
    expect(dois.map((l) => [l.tamanho, l.quantidade])).toEqual([["P", 4], ["M", 2]]);
    expect(totalDoPedido(dois)).toBe(30000);
  });

  it("o que há livre sai do estoque e o que passar disso vai para a produção", () => {
    const comSaldo = { ...pijama, tamanhos: [{ skuId: "s-p", tamanho: "P", saldo: 3 }] };

    const um = adicionarAoPedido([], comSaldo, { P: 2 });
    const dois = adicionarAoPedido(um, comSaldo, { P: 3 });

    expect(um.map((l) => [l.doEstoque, l.quantidade])).toEqual([[true, 2]]);
    expect(dois.map((l) => [l.doEstoque, l.quantidade])).toEqual([[true, 3], [false, 2]]);
  });

  it("monta o pedido com o preço de cada item, o sinal e o vencimento do restante", () => {
    const pedido = montarPedidoDeEncomenda({
      clienteId: "c1",
      dataDoPedido: "2026-11-16",
      previsaoDeEntrega: "2026-12-01",
      linhas: adicionarAoPedido([], pijama, { P: 2 }),
      pagamentos: [{ ...pagamentoEmBranco(3000), meioId: "m1" }],
      vencimentoDoRestante: "",
      observacao: " ",
      meiosComParcelas: new Set(),
      meiosDeCartao: new Set(),
    });

    expect(pedido.itens).toEqual([{ skuId: "s-p", quantidade: 2, precoUnitario: "50.00", doEstoque: false }]);
    expect(pedido.pagamentos).toEqual([{ meioDePagamentoId: "m1", valor: "30.00", parcelas: 1, bandeira: null, primeiroVencimento: null }]);
    expect(pedido.vencimentoDoRestante).toBeNull();
    expect(pedido.observacao).toBeNull();
  });
});

describe("produção", () => {
  it("lê o fabricado digitado, com sinal para corrigir", () => {
    expect(producaoDigitada("")).toBe(0);
    expect(producaoDigitada("5")).toBe(5);
    expect(producaoDigitada("+3")).toBe(3);
    expect(producaoDigitada("-2")).toBe(-2);
    expect(producaoDigitada("1,5")).toBeNaN();
    expect(faltaFabricar({ solicitada: 5, fabricada: 2 })).toBe(3);
    expect(quantidadeDigitada("12")).toBe(12);
    expect(quantidadeDigitada("x")).toBeNaN();
  });
});

describe("entrega: o sinal que acompanha a venda", () => {
  const antiga = { id: "e1", numero: 1, dataDoPedido: "2026-11-01", recebiveis: recebiveis([100, "Quitado"], [150, "Aberto"]) };
  const nova = { id: "e2", numero: 2, dataDoPedido: "2026-11-10", recebiveis: recebiveis([80, "Quitado"]) };

  it("leva a encomenda inteira só quando cabe no total da venda", () => {
    expect(recebiveisQueAcompanham([antiga], 10000)).toEqual({ jaCoberto: 0, encomendaIds: [] });
    expect(recebiveisQueAcompanham([antiga], 25000)).toEqual({ jaCoberto: 25000, encomendaIds: ["e1"] });
  });

  it("anda da encomenda mais antiga para a mais nova e para quando não cabe", () => {
    expect(recebiveisQueAcompanham([nova, antiga], 30000)).toEqual({ jaCoberto: 25000, encomendaIds: ["e1"] });
    expect(recebiveisQueAcompanham([nova, antiga], 33000)).toEqual({ jaCoberto: 33000, encomendaIds: ["e1", "e2"] });
  });

  it("ignora os recebíveis cancelados, e encomenda sem nada a receber não conta", () => {
    const cancelada = { id: "e3", numero: 3, dataDoPedido: "2026-11-12", recebiveis: recebiveis([90, "Cancelado"]) };

    expect(recebiveisQueAcompanham([cancelada], 50000)).toEqual({ jaCoberto: 0, encomendaIds: [] });
  });

  it("monta o pedido de entrega com as peças da encomenda, as do estoque e o restante", () => {
    const pedido = montarPedidoDeEntrega({
      clienteId: "c1",
      data: "2026-11-16",
      entregas: [{ itemDeEncomendaId: "i1", quantidade: 2 }],
      estoque: [{ skuId: "s-m", quantidade: 1, preco: 5000, desconto: 0 }],
      descontoDaVenda: 500,
      pagamentos: [{ ...pagamentoEmBranco(3000), meioId: "m1" }],
      vencimentoDoRestante: "2026-12-20",
      observacao: "",
      meiosComParcelas: new Set(),
      meiosDeCartao: new Set(),
    });

    expect(pedido.itens).toEqual([{ itemDeEncomendaId: "i1", quantidade: 2 }]);
    expect(pedido.itensDeEstoque).toEqual([{ skuId: "s-m", quantidade: 1, precoUnitario: "50.00", desconto: "0.00" }]);
    expect(pedido.desconto).toBe("5.00");
    expect(pedido.vencimentoDoRestante).toBe("2026-12-20");
  });
});

describe("Encomendas no menu", () => {
  const encomendas = MODULOS.find((m) => m.id === "encomendas")!;

  it("tem a nova encomenda nas operações e a lista nos registros", () => {
    expect(encomendas.frentes?.operacoes?.map((i) => i.id)).toEqual(["encomendas/encomendas/nova", "encomendas/entregar-encomenda", "encomendas/producao"]);
    expect(encomendas.frentes?.registros?.map((i) => i.id)).toEqual(["encomendas/encomendas"]);
  });

  it("dá título às abas e junta nova encomenda e encomenda aberta na mesma aba", () => {
    expect(tituloDaRota("encomendas/encomendas")).toBe("Encomendas");
    expect(tituloDaRota("encomendas/encomendas/nova")).toBe("Nova encomenda");
    expect(tipoDaRota("encomendas/encomendas/nova")).toBe(tipoDaRota("encomendas/encomendas/abc"));
  });
});

describe("peça sob medida", () => {
  it("vai sem SKU, com o nome padrão, o tamanho e a observação, e o mesmo tamanho soma na linha", () => {
    const linhas = adicionarSobMedida(adicionarSobMedida([], "52", 1), "52", 1);
    const linha = { ...linhas[0]!, preco: 9000, observacao: " sem bolso " };
    const pedido = montarPedidoDeEncomenda({ clienteId: "c1", dataDoPedido: "2026-11-16", previsaoDeEntrega: "2026-11-30", linhas: [linha], pagamentos: [], vencimentoDoRestante: "", observacao: "", meiosComParcelas: new Set(), meiosDeCartao: new Set() });

    expect(linhas).toHaveLength(1);
    expect(pedido.itens).toEqual([{ skuId: null, quantidade: 2, precoUnitario: "90.00", doEstoque: false, descricao: "Peça fora do cadastro", tamanho: "52", observacao: "sem bolso" }]);
  });
});

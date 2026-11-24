import { describe, expect, it } from "vitest";
import { ehAVista, previaDasParcelas, quantidadeDoItem, totaisDaCompra, totalDoItemEmCentavos, valorUnitarioDoItem, type ItemEmEdicao } from "@/features/compras/registros/valores";
import { MODULOS, tipoDaRota, tituloDaRota } from "@/app/modulos";

const item = (quantidade: string, valorUnitario: string): ItemEmEdicao => ({ chave: crypto.randomUUID(), descricao: "Malha", unidade: "kg", quantidade, valorUnitario });

describe("itens da compra", () => {
  it("lê quantidade com até 3 casas e valor unitário com até 4, à brasileira", () => {
    expect(quantidadeDoItem("2,5")).toBe(2.5);
    expect(quantidadeDoItem("0,001")).toBe(0.001);
    expect(quantidadeDoItem("2,5555")).toBeNaN();
    expect(quantidadeDoItem("0")).toBeNaN();
    expect(quantidadeDoItem("")).toBeNaN();
    expect(valorUnitarioDoItem("12,3456")).toBe(12.3456);
    expect(valorUnitarioDoItem("12,34567")).toBeNaN();
    expect(valorUnitarioDoItem("0")).toBe(0);
    expect(valorUnitarioDoItem("")).toBeNaN();
  });

  it("calcula o total do item em centavos, arredondando o meio centavo para cima, como o servidor", () => {
    expect(totalDoItemEmCentavos(10, 12.5)).toBe(12500);
    expect(totalDoItemEmCentavos(2.5, 4)).toBe(1000);
    expect(totalDoItemEmCentavos(1, 0.005)).toBe(1);
    expect(totalDoItemEmCentavos(3, 0.1)).toBe(30);
    expect(totalDoItemEmCentavos(0.001, 12.3456)).toBe(1);
  });

  it("soma só os itens completos e aplica desconto e frete", () => {
    const itens = [item("10", "12,5"), item("2,5", "4"), item("", "9"), item("3", "")];
    expect(totaisDaCompra(itens, 1500, 1000)).toEqual({ subtotal: 13500, total: 13000 });
  });
});

describe("prévia das parcelas", () => {
  const trintaSessentaNoventa = { numeroDeParcelas: 3, primeiroVencimentoEmDias: 30, intervaloEmDias: 30 };

  it("reparte em centavos com o resto na última parcela", () => {
    const parcelas = previaDasParcelas(13000, trintaSessentaNoventa, "2026-11-16");
    expect(parcelas.map((p) => p.valor)).toEqual([4333, 4333, 4334]);
    expect(parcelas.reduce((s, p) => s + p.valor, 0)).toBe(13000);
  });

  it("vence por dias corridos a partir da data e passa o fim de semana para a segunda-feira", () => {
    // 2026-11-16 + 30 = 2026-12-16 (quarta); + 60 = 2027-01-15 (sexta); + 90 = 2027-02-14 (domingo) → segunda 15.
    expect(previaDasParcelas(9000, trintaSessentaNoventa, "2026-11-16").map((p) => p.vencimento)).toEqual(["2026-12-16", "2027-01-15", "2027-02-15"]);
  });

  it("à vista de sábado vence na segunda-feira", () => {
    const aVista = { numeroDeParcelas: 1, primeiroVencimentoEmDias: 0, intervaloEmDias: 0 };
    expect(previaDasParcelas(5000, aVista, "2026-11-14")).toEqual([{ numero: 1, vencimento: "2026-11-16", valor: 5000 }]);
  });

  it("sem data, sem total ou sem condição, não há prévia", () => {
    expect(previaDasParcelas(0, trintaSessentaNoventa, "2026-11-16")).toEqual([]);
    expect(previaDasParcelas(1000, trintaSessentaNoventa, "")).toEqual([]);
  });

  it("só é à vista a condição de uma parcela que vence na data da compra", () => {
    expect(ehAVista({ numeroDeParcelas: 1, primeiroVencimentoEmDias: 0, intervaloEmDias: 0 })).toBe(true);
    expect(ehAVista({ numeroDeParcelas: 1, primeiroVencimentoEmDias: 30, intervaloEmDias: 0 })).toBe(false);
    expect(ehAVista(trintaSessentaNoventa)).toBe(false);
  });
});

describe("Compras no menu", () => {
  const compras = MODULOS.find((m) => m.id === "compras")!;

  it("tem a nova compra nas operações, a lista nos registros e o relatório por fornecedor", () => {
    expect(compras.frentes?.operacoes?.map((i) => i.id)).toEqual(["compras/compras/nova"]);
    expect(compras.frentes?.registros?.map((i) => i.id)).toEqual(["compras/compras"]);
    expect(MODULOS.find((m) => m.id === "relatorios")?.frentes?.relatorios?.map((i) => i.id)).toContain("relatorios/compras-por-fornecedor");
  });

  it("dá título às abas e junta nova compra e compra aberta na mesma aba", () => {
    expect(tituloDaRota("compras/compras")).toBe("Compras");
    expect(tituloDaRota("compras/compras/nova")).toBe("Nova compra");
    expect(tituloDaRota("relatorios/compras-por-fornecedor")).toBe("Compras por fornecedor");
    expect(tipoDaRota("compras/compras/nova")).toBe(tipoDaRota("compras/compras/abc"));
  });
});

import { describe, expect, it } from "vitest";
import { decimalDoAjuste } from "@/features/financeiro/extrato/AjustarConta";
import { centavosDoValor, devedorDoTitulo, dividirEmParcelas, hojeEmTexto, podeBaixar, podeCancelar, reais, somarMeses, taxaPeloPercentual, textoDaParcela, valorMovimentado } from "@/features/financeiro/titulos/valores";

describe("valores do financeiro", () => {
  it("mostra dinheiro em reais, com o sinal na frente do R$", () => {
    expect(reais(1234.5)).toBe("R$ 1.234,50");
    expect(reais("0.1")).toBe("R$ 0,10");
    expect(reais(-10)).toBe("-R$ 10,00");
    expect(reais(null)).toBe("R$ 0,00");
  });

  it("converte o valor do servidor em centavos sem erro de ponto flutuante", () => {
    expect(centavosDoValor(33.33)).toBe(3333);
    expect(centavosDoValor("1234.56")).toBe(123456);
    expect(centavosDoValor(0.29)).toBe(29);
  });

  it("o dinheiro da baixa soma juros e multa e tira desconto e taxa, como o servidor", () => {
    expect(valorMovimentado({ valor: 10000, juros: 200, multa: 100, desconto: 300, taxa: 0 })).toBe(10000);
    expect(valorMovimentado({ valor: 10000, juros: 0, multa: 0, desconto: 0, taxa: 320 })).toBe(9680);
  });

  it("a taxa pelo percentual do título arredonda para o centavo", () => {
    expect(taxaPeloPercentual(10000, 3.2)).toBe(320);
    expect(taxaPeloPercentual(3333, 2.5)).toBe(83);
    expect(taxaPeloPercentual(10000, null)).toBe(0);
  });

  it("só o título aberto ou parcial recebe baixa, e só o aberto sem baixa cancela", () => {
    expect(podeBaixar({ status: "Aberto" })).toBe(true);
    expect(podeBaixar({ status: "Parcial" })).toBe(true);
    expect(podeBaixar({ status: "Quitado" })).toBe(false);
    expect(podeBaixar({ status: "Cancelado" })).toBe(false);
    expect(podeCancelar({ status: "Aberto", valorBaixado: 0 })).toBe(true);
    expect(podeCancelar({ status: "Parcial", valorBaixado: 10 })).toBe(false);
  });

  it("a parcela só aparece quando o título é parcelado", () => {
    expect(textoDaParcela({ parcela: 2, totalDeParcelas: 3 })).toBe("2/3");
    expect(textoDaParcela({ parcela: 1, totalDeParcelas: 1 })).toBe("—");
  });

  it("a data de hoje sai no formato do campo de data", () => {
    expect(hojeEmTexto(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("o ajuste que tira do saldo vai negativo", () => {
    expect(decimalDoAjuste(550, "saida")).toBe("-5.50");
    expect(decimalDoAjuste(550, "entrada")).toBe("5.50");
  });
});

describe("substituição de títulos", () => {
  it("divide o total em partes iguais, com o resto de centavos na última, mês a mês", () => {
    expect(dividirEmParcelas(30000, 3, "2026-12-10")).toEqual([
      { valor: 10000, vencimento: "2026-12-10" },
      { valor: 10000, vencimento: "2027-01-10" },
      { valor: 10000, vencimento: "2027-02-10" },
    ]);
    expect(dividirEmParcelas(10001, 3, "2026-12-10").map((p) => p.valor)).toEqual([3333, 3333, 3335]);
    expect(dividirEmParcelas(5000, 1, "2026-12-10")).toEqual([{ valor: 5000, vencimento: "2026-12-10" }]);
    expect(dividirEmParcelas(5000, 0, "2026-12-10")).toHaveLength(1);
  });

  it("o dia 31 vira o último dia do mês curto", () => {
    expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMeses("2026-11-30", 3)).toBe("2027-02-28");
    expect(somarMeses("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("o devedor junta cliente, revendedor e operadora", () => {
    expect(devedorDoTitulo({ clienteId: "c1" })).toBe(devedorDoTitulo({ clienteId: "c1", revendedorId: null }));
    expect(devedorDoTitulo({ clienteId: "c1" })).not.toBe(devedorDoTitulo({ operadoraId: "o1" }));
  });
});

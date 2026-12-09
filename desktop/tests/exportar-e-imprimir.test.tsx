// @vitest-environment jsdom
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { linhasParaExportar } from "@/shared/grid/exportar";
import { paramsIniciais } from "@/shared/grid/logica";
import { montarCsv, textoDaCelula } from "@/shared/lib/exportar";
import { romaneioDaFicha } from "@/features/fichas/registros/romaneio";
import type { Ficha } from "@/features/fichas/registros/api";

describe("exportação em CSV", () => {
  it("lê o texto de uma célula desenhada", () => {
    expect(textoDaCelula(createElement("div", null, createElement("strong", null, "Ana"), createElement("span", null, "11 9999")))).toBe("Ana 11 9999");
    expect(textoDaCelula(null)).toBe("");
  });

  it("usa ponto e vírgula, dobra aspas e não deixa virar fórmula", () => {
    expect(montarCsv([['Pijama "azul"', "=1+1", "-5,00"]])).toBe('﻿"Pijama ""azul""";"\'=1+1";"-5,00"');
  });

  it("junta todas as páginas, não só a que está à vista", async () => {
    const linhas = await linhasParaExportar(
      [{ id: "n", titulo: "Nome", celula: (l: { nome: string }) => l.nome }],
      async (p) => ({ itens: [{ nome: `pagina ${p.pagina}` }], total: 3 }),
      paramsIniciais(),
    );
    expect(linhas).toEqual([["Nome"], ["pagina 1"], ["pagina 2"], ["pagina 3"]]);
  });
});

describe("romaneio da ficha", () => {
  it("soma as peças enviadas no atacado e pede a assinatura do revendedor", () => {
    const ficha = {
      referencia: "FIC-000001", revendedor: "Maria", dataDeEnvio: "2026-12-01", prazoDeAcerto: null, comissaoPercentual: 10, observacao: null,
      itens: [{ referencia: "R1", produto: "Pijama", tamanho: "P", enviada: 3, precoUnitario: 40 }],
    } as unknown as Ficha;

    const documento = romaneioDaFicha(ficha);

    expect(documento.titulo).toBe("Romaneio FIC-000001");
    expect(documento.totais[0]).toEqual(["Peças", "3"]);
    expect(documento.totais[1]![1]).toContain("120,00");
    expect(documento.assinatura).toBe("Maria");
  });
});

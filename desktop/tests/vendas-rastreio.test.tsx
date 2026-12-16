// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { colunasDasVendas } from "@/features/vendas/registros/colunas";
import type { VendaResumo } from "@/features/vendas/registros/api";
import { textoDaCelula } from "@/shared/lib/exportar";

const venda = (documentos: VendaResumo["documentos"]): VendaResumo =>
  ({ id: "v1", referencia: "VEN-000001", origem: "Encomenda", pecas: 4, total: 200, documentos }) as VendaResumo;
const encomenda = { tipo: "Encomenda", id: "e1", referencia: "ENC-000001" } as const;
const coluna = (id: string) => colunasDasVendas(vi.fn()).find((c) => c.id === id)!;

describe("rastrear a venda pela linha", () => {
  it("a origem mostra o número da encomenda no lugar da palavra", () => {
    expect(textoDaCelula(coluna("origem").celula(venda([encomenda])))).toBe("ENC-000001");
    expect(textoDaCelula(coluna("origem").celula(venda([])))).toBe("Encomenda");
  });

  it("peças e total viram vínculos sem sumir da exportação", () => {
    expect(textoDaCelula(coluna("pecas").celula(venda([])))).toBe("4");
    expect(textoDaCelula(coluna("total").celula(venda([])))).toContain("200,00");
  });
});

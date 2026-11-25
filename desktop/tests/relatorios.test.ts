import { describe, expect, it } from "vitest";
import { MODULOS, moduloDaRota, rotaCanonica, tipoDaRota, tituloDaRota } from "@/app/modulos";
import { RELATORIOS, rotaDoRelatorio, rotaDoRelatorioNoModulo } from "@/app/relatorios";
import { listarRelatorios } from "@/features/relatorios/listagem";
import { paramsIniciais } from "@/shared/grid/logica";

describe("relatórios nos menus", () => {
  it("cada relatório aparece no menu Relatórios e no do módulo dele, e é uma tela só", () => {
    for (const r of RELATORIOS) {
      const noModulo = rotaDoRelatorioNoModulo(r);
      expect(MODULOS.find((m) => m.id === r.moduloId)?.frentes?.relatorios?.map((i) => i.id)).toContain(noModulo);
      expect(MODULOS.find((m) => m.id === "relatorios")?.frentes?.relatorios?.map((i) => i.id)).toContain(rotaDoRelatorio(r));
      expect(moduloDaRota(noModulo)?.id).toBe(r.moduloId);
      expect(rotaCanonica(noModulo)).toBe(rotaDoRelatorio(r));
      expect(tipoDaRota(noModulo)).toBe(tipoDaRota(rotaDoRelatorio(r)));
      expect(tituloDaRota(noModulo)).toBe(r.nome);
    }
  });

  it("o menu Relatórios tem o cadastro de relatórios", () => {
    expect(MODULOS.find((m) => m.id === "relatorios")?.frentes?.cadastros?.map((i) => i.id)).toEqual(["relatorios/cadastro"]);
    expect(tituloDaRota("relatorios/cadastro")).toBe("Cadastro de relatórios");
  });

  it("o cadastro busca sem acento, filtra por módulo e ordena", () => {
    const nome = (id: string) => id;
    const listar = (mudanca: object) => listarRelatorios(RELATORIOS, { ...paramsIniciais(), ...mudanca }, nome).itens.map((r) => r.chave);

    expect(listar({})).toHaveLength(RELATORIOS.length);
    expect(listar({ busca: "FICHAS aberto" })).toEqual(["fichas-em-aberto"]);
    expect(listar({ filtros: { modulo: "compras" } })).toEqual(["compras-por-fornecedor"]);
    expect(listar({ filtros: { tipo: "personalizado" } })).toEqual([]);
    expect(listar({ ordenar: [{ coluna: "nome", direcao: "desc" }] })[0]).toBe("vendas-por-produto");
  });
});

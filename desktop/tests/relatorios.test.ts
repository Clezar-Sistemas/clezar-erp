import { describe, expect, it } from "vitest";
import { MODULOS, moduloDaRota, tituloDaRota } from "@/app/modulos";
import { RELATORIOS, rotaDoRelatorio } from "@/app/relatorios";
import { listarRelatorios } from "@/features/relatorios/listagem";
import { paramsIniciais } from "@/shared/grid/logica";

describe("relatórios nos menus", () => {
  it("os relatórios ficam só no menu Relatórios", () => {
    for (const r of RELATORIOS) {
      const rota = rotaDoRelatorio(r);
      expect(MODULOS.find((m) => m.id === "relatorios")?.frentes?.relatorios?.map((i) => i.id)).toContain(rota);
      expect(moduloDaRota(rota)?.id).toBe("relatorios");
      expect(tituloDaRota(rota)).toBe(r.nome);
    }
    expect(MODULOS.filter((m) => m.frentes?.relatorios).map((m) => m.id)).toEqual(["relatorios"]);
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

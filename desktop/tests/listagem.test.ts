import { describe, expect, it, vi } from "vitest";
import { ErroDeCarregamento } from "../src/renderer/src/grid/DataGrid";
import { paraConsulta, carregarDoServidor } from "../src/renderer/src/grid/servidor";
import { paramsIniciais } from "../src/renderer/src/grid/logica";

describe("paraConsulta", () => {
  it("monta a query do contrato comum", () => {
    const consulta = paraConsulta({
      busca: "  ana ",
      filtros: { tipo: "atacado", nome: "sil va" },
      ordenar: { coluna: "nome", direcao: "desc" },
      pagina: 3,
      tamanho: 50,
    });

    expect(consulta).toEqual({ busca: "ana", pagina: 3, tamanho: 50, ordenar: "nome:desc", filtro: ["tipo:atacado", "nome:sil va"] });
  });

  it("omite o que está vazio", () => {
    expect(paraConsulta(paramsIniciais())).toEqual({ pagina: 1, tamanho: 25 });
  });
});

describe("carregarDoServidor", () => {
  const params = paramsIniciais();

  it("devolve a página, convertendo o total que vem como texto", async () => {
    const chamar = vi.fn(async () => ({ data: { itens: [{ id: "1" }], total: "42" }, response: { status: 200 } }));

    const pagina = await carregarDoServidor<{ id: string }>(chamar)(params);

    expect(pagina).toEqual({ itens: [{ id: "1" }], total: 42 });
    expect(chamar).toHaveBeenCalledWith({ pagina: 1, tamanho: 25 });
  });

  it.each([
    [401, undefined, "sessao"],
    [403, undefined, "permissao"],
    [400, { title: "Há campos inválidos." }, "validacao"],
    [503, { title: "Não foi possível conectar ao servidor." }, "rede"],
    [500, { traceId: "abc" }, "servidor"],
  ])("erro %i vira o estado de erro padrão (%s)", async (status, corpo, tipo) => {
    const chamar = async () => ({ error: corpo, response: { status } });

    const falha = await carregarDoServidor(chamar)(params).catch((e: unknown) => e);

    expect(falha).toBeInstanceOf(ErroDeCarregamento);
    expect((falha as ErroDeCarregamento).erro.tipo).toBe(tipo);
    if (tipo === "servidor") expect((falha as ErroDeCarregamento).erro.rastreio).toBe("abc");
  });
});

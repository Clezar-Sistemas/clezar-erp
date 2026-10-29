import { describe, expect, it, vi } from "vitest";
import { ErroDeCarregamento } from "../src/renderer/src/grid/DataGrid";
import { paraConsulta, carregarDoServidor } from "../src/renderer/src/grid/servidor";
import { paramsIniciais, periodoDe, valorDePeriodo } from "../src/renderer/src/grid/logica";
import { formatarData } from "../src/renderer/src/lib/formatos";

describe("paraConsulta", () => {
  it("monta a query do contrato comum", () => {
    const consulta = paraConsulta({
      busca: "  ana ",
      filtros: { tipo: "atacado", nome: "sil va" },
      ordenar: [{ coluna: "nome", direcao: "desc" }],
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

  it("pedido recusado (400) mostra o motivo que o servidor deu, não a mensagem genérica de formulário", async () => {
    const motivo = "Não é possível ordenar por 'documento'. Colunas disponíveis: cidade, criadoEm, nome.";
    const chamar = async () => ({ error: { title: "Há campos inválidos.", errors: { ordenar: [motivo] } }, response: { status: 400 } });

    const falha = (await carregarDoServidor(chamar)(params).catch((e: unknown) => e)) as ErroDeCarregamento;

    expect(falha.erro.titulo).toBe("Não foi possível montar a lista");
    expect(falha.erro.detalhe).toBe(motivo);
    expect(falha.erro.repetivel).toBe(false);
  });
});

describe("ordenação por várias colunas na consulta", () => {
  it("manda as colunas separadas por vírgula, da mais para a menos importante, e nada quando não há", () => {
    const base = { busca: "", filtros: {}, pagina: 1, tamanho: 25 };
    expect(paraConsulta({ ...base, ordenar: [{ coluna: "cidade", direcao: "asc" }, { coluna: "nome", direcao: "desc" }] }).ordenar).toBe("cidade:asc,nome:desc");
    expect(paraConsulta({ ...base, ordenar: [] }).ordenar).toBeUndefined();
  });
});

describe("filtro de período", () => {
  it("compõe e separa o valor de..ate, com qualquer ponta opcional", () => {
    expect(valorDePeriodo("2026-10-01", "2026-10-31")).toBe("2026-10-01..2026-10-31");
    expect(valorDePeriodo("2026-10-01", "")).toBe("2026-10-01..");
    expect(valorDePeriodo("", "2026-10-31")).toBe("..2026-10-31");
    expect(valorDePeriodo("", "")).toBe("");
    expect(periodoDe("2026-10-01..")).toEqual({ de: "2026-10-01", ate: "" });
    expect(periodoDe("..2026-10-31")).toEqual({ de: "", ate: "2026-10-31" });
    expect(periodoDe("")).toEqual({ de: "", ate: "" });
  });

  it("formata a data para a tela e deixa passar o que não é data", () => {
    expect(formatarData("2026-10-18")).toBe("18/10/2026");
    expect(formatarData("amanhã")).toBe("amanhã");
  });
});

import { describe, expect, it, vi } from "vitest";
import { consultarCep, listarCidades, Localizador } from "../src/main/enderecos";

const resposta = (corpo: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => corpo }) as unknown as Response;

describe("consulta de CEP (ViaCEP)", () => {
  it("devolve o endereço do CEP, chamando só o endereço fixo do ViaCEP com os dígitos", async () => {
    const buscar = vi.fn(async () => resposta({ cep: "80010-000", logradouro: "Rua XV de Novembro", bairro: "Centro", localidade: "Curitiba", uf: "pr" }));

    const r = await consultarCep("80010-000", buscar);

    expect(r).toEqual({ ok: true, logradouro: "Rua XV de Novembro", bairro: "Centro", cidade: "Curitiba", uf: "PR" });
    expect((buscar.mock.calls[0] as unknown as [string])[0]).toBe("https://viacep.com.br/ws/80010000/json/");
  });

  it("CEP que não existe, resposta fora do ar e CEP incompleto viram mensagens para a pessoa, sem exceção", async () => {
    expect(await consultarCep("99999999", async () => resposta({ erro: "true" }))).toEqual({ ok: false, erro: "CEP não encontrado. Preencha o endereço manualmente." });
    expect(await consultarCep("80010000", async () => resposta({}, false))).toMatchObject({ ok: false, erro: expect.stringContaining("Não foi possível consultar o CEP") });
    expect(await consultarCep("80010000", async () => { throw new Error("rede"); })).toMatchObject({ ok: false });

    const buscar = vi.fn();
    expect(await consultarCep("8001", buscar)).toEqual({ ok: false, erro: "Informe um CEP com 8 dígitos." });
    expect(await consultarCep({ hack: 1 }, buscar)).toMatchObject({ ok: false });
    expect(buscar).not.toHaveBeenCalled();
  });

  it("texto muito longo vindo do servidor é cortado", async () => {
    const r = await consultarCep("80010000", async () => resposta({ logradouro: "x".repeat(900), bairro: "b", localidade: "c", uf: "PRX" }));
    expect(r.ok && r.logradouro.length).toBe(200);
    expect(r.ok && r.uf).toBe("PR");
  });
});

describe("localização no mapa (OpenStreetMap)", () => {
  const endereco = { logradouro: "Rua XV de Novembro", numero: "100", bairro: "Centro", cidade: "Curitiba", uf: "PR" };
  const semEspera = { agora: () => 0, dormir: async () => undefined };

  it("devolve a posição do primeiro resultado e se identifica ao servidor do mapa", async () => {
    const buscar = vi.fn(async () => resposta([{ lat: "-25.4284", lon: "-49.2733" }]));

    const r = await new Localizador(buscar, "1.2.3", semEspera.agora, semEspera.dormir).localizar(endereco);

    expect(r).toEqual({ ok: true, latitude: -25.4284, longitude: -49.2733 });
    const [url, init] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.startsWith("https://nominatim.openstreetmap.org/search?")).toBe(true);
    expect(decodeURIComponent(url)).toContain("Rua XV de Novembro, 100, Centro, Curitiba, PR, Brasil");
    expect((init.headers as Record<string, string>)["User-Agent"]).toBe("ClezarERP/1.2.3");
  });

  it("se o mapa não conhece o número, tenta a rua sem ele; se nada acha, avisa", async () => {
    const buscar = vi.fn().mockResolvedValueOnce(resposta([])).mockResolvedValueOnce(resposta([{ lat: "-25.4", lon: "-49.2" }]));
    const l = new Localizador(buscar, "1", semEspera.agora, semEspera.dormir);
    expect(await l.localizar(endereco)).toEqual({ ok: true, latitude: -25.4, longitude: -49.2 });
    expect(buscar).toHaveBeenCalledTimes(2);

    const vazio = vi.fn(async () => resposta([]));
    expect(await new Localizador(vazio, "1", semEspera.agora, semEspera.dormir).localizar(endereco)).toEqual({ ok: false, erro: "Endereço não encontrado no mapa. Confira a rua e a cidade." });
  });

  it("espera pelo menos 1 segundo entre consultas, mesmo entre pedidos diferentes", async () => {
    const dormir = vi.fn(async () => undefined);
    let relogio = 10_000;
    const l = new Localizador(async () => resposta([{ lat: "-1", lon: "-1" }]), "1", () => relogio, dormir);

    await l.localizar(endereco);
    relogio += 300;
    await l.localizar(endereco);

    expect(dormir).toHaveBeenCalledTimes(1);
    expect((dormir.mock.calls[0] as unknown as [number])[0]).toBeGreaterThanOrEqual(800);
  });

  it("recusa endereço sem cidade, ignora posição inválida e transforma falha de rede em mensagem", async () => {
    const buscar = vi.fn();
    expect(await new Localizador(buscar).localizar({ logradouro: "Rua A" })).toMatchObject({ ok: false, erro: expect.stringContaining("cidade") });
    expect(buscar).not.toHaveBeenCalled();

    const invalida = vi.fn(async () => resposta([{ lat: "999", lon: "abc" }]));
    expect(await new Localizador(invalida, "1", semEspera.agora, semEspera.dormir).localizar(endereco)).toMatchObject({ ok: false });

    const fora = async () => { throw new Error("sem rede"); };
    expect(await new Localizador(fora, "1", semEspera.agora, semEspera.dormir).localizar(endereco)).toMatchObject({ ok: false, erro: expect.stringContaining("Não foi possível consultar o mapa") });
  });
});

describe("cidades da UF (IBGE)", () => {
  it("devolve os municípios, guarda a lista e só aceita UF com duas letras", async () => {
    const buscar = vi.fn(async () => resposta([{ nome: "Criciúma" }, { nome: "Içara" }]));
    const guardadas = new Map<string, string[]>();
    expect(await listarCidades("sc", buscar, guardadas)).toEqual({ ok: true, cidades: ["Criciúma", "Içara"] });
    await listarCidades("SC", buscar, guardadas);
    expect(buscar).toHaveBeenCalledTimes(1);
    expect((buscar.mock.calls as unknown as string[][])[0]![0]).toBe("https://servicodados.ibge.gov.br/api/v1/localidades/estados/SC/municipios?orderBy=nome");
    expect(await listarCidades("../x", buscar, guardadas)).toMatchObject({ ok: false });
  });

  it("falha de rede vira mensagem, sem exceção", async () => {
    const buscar = vi.fn(async () => {
      throw new Error("fora do ar");
    });
    expect(await listarCidades("SC", buscar, new Map())).toMatchObject({ ok: false });
  });
});

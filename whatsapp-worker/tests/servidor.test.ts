import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GerenciadorDeSessoes } from "../src/gerenciador-de-sessoes.js";
import { criarServidor } from "../src/servidor.js";
import { ArmazemFalso, assentar, EMPRESA, FabricaFalsa, MENSAGEM, NUMERO, RelatorFalso } from "./falsos.js";

const SEGREDO = "segredo-de-teste-123456";
const rapido = { minimoMs: 0, maximoMs: 0, memoriaDeEnviados: 10, esperar: async () => undefined, sortear: () => 0 };

describe("servidor HTTP do worker", () => {
  let fabrica: FabricaFalsa;
  let relator: RelatorFalso;
  let base: string;
  let fechar: () => Promise<void>;

  beforeEach(async () => {
    fabrica = new FabricaFalsa();
    relator = new RelatorFalso();
    const gerenciador = new GerenciadorDeSessoes(fabrica, new ArmazemFalso(), relator, rapido);
    const servidor = criarServidor(gerenciador, SEGREDO);
    await new Promise<void>((resolver) => servidor.listen(0, "127.0.0.1", resolver));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    fechar = () => new Promise((resolver) => servidor.close(() => resolver()));
  });

  afterEach(async () => {
    await fechar();
  });

  const post = (caminho: string, corpo: unknown, segredo: string | null = SEGREDO) =>
    fetch(base + caminho, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(segredo ? { "X-Worker-Segredo": segredo } : {}) },
      body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
    });

  it("responde à checagem de saúde sem segredo", async () => {
    expect((await fetch(`${base}/saude`)).status).toBe(200);
  });

  it("recusa chamada sem o segredo ou com o segredo errado", async () => {
    expect((await post(`/sessoes/${NUMERO}/iniciar`, { empresaId: EMPRESA }, null)).status).toBe(401);
    expect((await post(`/sessoes/${NUMERO}/iniciar`, { empresaId: EMPRESA }, "outro-segredo-qualquer")).status).toBe(401);
    expect(fabrica.criadas).toHaveLength(0);
  });

  it("abre e encerra a sessão de um número", async () => {
    expect((await post(`/sessoes/${NUMERO}/iniciar`, { empresaId: EMPRESA })).status).toBe(204);
    expect(fabrica.criadas).toHaveLength(1);

    expect((await post(`/sessoes/${NUMERO}/encerrar`, { empresaId: EMPRESA })).status).toBe(204);
    expect(fabrica.criadas[0]!.encerrada).toBe(true);
  });

  it("aceita a mensagem de uma sessão pronta e a envia", async () => {
    await post(`/sessoes/${NUMERO}/iniciar`, { empresaId: EMPRESA });
    fabrica.criadas[0]!.retornos.aoFicarPronta("5511988887777");

    const resposta = await post("/mensagens", { empresaId: EMPRESA, numeroId: NUMERO, mensagemId: MENSAGEM, destino: "5511999998888", texto: "Oi" });
    await assentar();

    expect(resposta.status).toBe(202);
    expect(relator.eventos.at(-1)).toMatchObject({ tipo: "enviada", mensagemId: MENSAGEM });
  });

  it("devolve 409 quando o número não está pronto, para a API tentar depois", async () => {
    expect((await post("/mensagens", { empresaId: EMPRESA, numeroId: NUMERO, mensagemId: MENSAGEM, destino: "5511999998888", texto: "Oi" })).status).toBe(409);

    await post(`/sessoes/${NUMERO}/iniciar`, { empresaId: EMPRESA });
    expect((await post("/mensagens", { empresaId: EMPRESA, numeroId: NUMERO, mensagemId: MENSAGEM, destino: "5511999998888", texto: "Oi" })).status).toBe(409);
  });

  it("aceita mensagem só de fotos e recusa fotos demais, mal formadas ou sem nada para enviar", async () => {
    await post(`/sessoes/${NUMERO}/iniciar`, { empresaId: EMPRESA });
    fabrica.criadas[0]!.retornos.aoFicarPronta("5511988887777");
    const base = { empresaId: EMPRESA, numeroId: NUMERO, mensagemId: MENSAGEM, destino: "5511999998888" };

    expect((await post("/mensagens", { ...base, texto: "", fotos: ["https://f/a.jpg"] })).status).toBe(202);
    expect((await post("/mensagens", { ...base, texto: "", fotos: [] })).status).toBe(400);
    expect((await post("/mensagens", { ...base, texto: "Oi", fotos: Array.from({ length: 11 }, (_, i) => `https://f/${i}.jpg`) })).status).toBe(400);
    expect((await post("/mensagens", { ...base, texto: "Oi", fotos: [5] })).status).toBe(400);
    expect((await post("/mensagens", { ...base, texto: "Oi", fotos: "https://f/a.jpg" })).status).toBe(400);
  });

  it.each([
    ["destino curto", { destino: "123", texto: "Oi" }],
    ["destino com letras", { destino: "55119999abcd", texto: "Oi" }],
    ["texto vazio", { destino: "5511999998888", texto: "  " }],
    ["texto enorme", { destino: "5511999998888", texto: "a".repeat(4001) }],
  ])("recusa %s com 400", async (_nome, parte) => {
    const resposta = await post("/mensagens", { empresaId: EMPRESA, numeroId: NUMERO, mensagemId: MENSAGEM, ...parte });
    expect(resposta.status).toBe(400);
  });

  it("recusa ids que não são GUID, JSON quebrado e corpo gigante", async () => {
    expect((await post("/sessoes/abc/iniciar", { empresaId: EMPRESA })).status).toBe(400);
    expect((await post(`/sessoes/${NUMERO}/iniciar`, { empresaId: "x" })).status).toBe(400);
    expect((await post(`/sessoes/${NUMERO}/iniciar`, "{quebrado")).status).toBe(400);
    expect((await post(`/sessoes/${NUMERO}/iniciar`, JSON.stringify({ empresaId: EMPRESA, lixo: "a".repeat(70_000) }))).status).toBe(413);
  });

  it("devolve 404 para rotas que não existem", async () => {
    expect((await post("/qualquer", {})).status).toBe(404);
    expect((await fetch(`${base}/mensagens`, { headers: { "X-Worker-Segredo": SEGREDO } })).status).toBe(404);
  });
});

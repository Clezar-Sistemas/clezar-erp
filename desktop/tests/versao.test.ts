import { describe, expect, it, vi } from "vitest";
import { consultarVersao, menorQue } from "../src/main/versao";

const resposta = (corpo: unknown, status = 200) => ({ ok: status < 300, status, json: async () => corpo }) as unknown as Response;

describe("versão mínima do app", () => {
  it.each([
    ["0.1.0", "0.2.0", true],
    ["0.9.0", "0.10.0", true],
    ["1.0.0", "0.9.9", false],
    ["0.2.0", "0.2.0", false],
    ["0.1.0", "", false],
    ["0.1.0", "v2", false],
  ])("%s com mínima %j: atualizar = %s", (atual, minima, esperado) => {
    expect(menorQue(atual, minima)).toBe(esperado);
  });

  it("pergunta ao servidor e só aceita link https", async () => {
    const buscar = vi.fn(async () => resposta({ versaoMinima: "0.2.0", linkDeDownload: "file:///etc/passwd" }));

    const situacao = await consultarVersao("https://erp.test", "0.1.0", buscar);

    expect(situacao).toEqual({ exigeAtualizar: true, atual: "0.1.0", minima: "0.2.0", link: "" });
    expect((buscar.mock.calls[0] as unknown as [string])[0]).toBe("https://erp.test/api/versao");
  });

  it("servidor sem a rota libera; erro ou rede fora pedem nova tentativa", async () => {
    expect(await consultarVersao("https://erp.test", "0.1.0", async () => resposta(null, 404))).toMatchObject({ exigeAtualizar: false });
    expect(await consultarVersao("https://erp.test", "0.1.0", async () => resposta(null, 503))).toBeNull();
    expect(await consultarVersao("https://erp.test", "0.1.0", async () => { throw new Error("rede"); })).toBeNull();
  });
});

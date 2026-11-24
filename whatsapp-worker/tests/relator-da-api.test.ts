import { describe, expect, it } from "vitest";
import { RelatorDaApi } from "../src/relator-da-api.js";
import type { EventoParaApi } from "../src/tipos.js";
import { EMPRESA, MENSAGEM, NUMERO } from "./falsos.js";

const evento = (tipo: EventoParaApi["tipo"]): EventoParaApi => ({ empresaId: EMPRESA, numeroId: NUMERO, tipo, mensagemId: MENSAGEM });

function montar(respostas: Array<number | "rede">) {
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  const esperas: number[] = [];
  const buscar = (async (url: URL | string, init: RequestInit) => {
    chamadas.push({ url: String(url), init });
    const proxima = respostas.shift() ?? 204;
    if (proxima === "rede") throw new TypeError("fetch failed");
    return new Response(null, { status: proxima });
  }) as typeof fetch;
  const relator = new RelatorDaApi({ urlDaApi: "http://api.local:5000", segredo: "segredo-123", buscar, esperar: async (ms) => void esperas.push(ms), tentativas: 4 });
  return { relator, chamadas, esperas };
}

describe("RelatorDaApi", () => {
  it("manda o evento ao endpoint interno com o segredo", async () => {
    const { relator, chamadas } = montar([204]);

    expect(await relator.relatar(evento("enviada"))).toBe("ok");

    expect(chamadas[0]!.url).toBe("http://api.local:5000/api/interno/whatsapp/eventos");
    expect((chamadas[0]!.init.headers as Record<string, string>)["X-Worker-Segredo"]).toBe("segredo-123");
    expect(JSON.parse(chamadas[0]!.init.body as string)).toEqual(evento("enviada"));
  });

  it("tenta de novo, com espera crescente, quando a API está fora do ar", async () => {
    const { relator, chamadas, esperas } = montar(["rede", 503, 204]);

    expect(await relator.relatar(evento("enviada"))).toBe("ok");

    expect(chamadas).toHaveLength(3);
    expect(esperas).toEqual([1000, 2000]);
  });

  it("desiste depois das tentativas e devolve 'erro'", async () => {
    const { relator, chamadas } = montar(["rede", "rede", "rede", "rede"]);

    expect(await relator.relatar(evento("falhou"))).toBe("erro");
    expect(chamadas).toHaveLength(4);
  });

  it("404 quer dizer que a API não conhece o número, e não se repete", async () => {
    const { relator, chamadas } = montar([404]);

    expect(await relator.relatar(evento("pronto"))).toBe("desconhecido");
    expect(chamadas).toHaveLength(1);
  });

  it("o QR não tem nova tentativa: o WhatsApp gera outro em segundos", async () => {
    const { relator, chamadas } = montar(["rede", 204]);

    expect(await relator.relatar(evento("qr"))).toBe("erro");
    expect(chamadas).toHaveLength(1);
  });
});

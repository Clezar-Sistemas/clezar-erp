import { describe, expect, it, vi } from "vitest";
import type { EventoDeWhatsapp } from "../src/comum/tipos";
import { AnalisadorDeSse, EscutaDeEventos, lerEvento } from "../src/main/eventos-de-whatsapp";
import { GerenteDeSessao, type DependenciasSessao } from "../src/main/sessao";

const dado = (e: object, tipo = "status") => `event: ${tipo}\ndata: ${JSON.stringify(e)}\n\n`;
const evento = (tipo: string, dados: string | null = null, numeroId = "n1") => ({ tipo, numeroId, dados });

/** Uma resposta SSE que entrega os pedaços e depois fecha, ou fica aberta esperando o abort. */
function fluxo(pedacos: string[], { fechar = true }: { fechar?: boolean } = {}): (sinal: AbortSignal) => Response {
  return (sinal) => {
    const codificador = new TextEncoder();
    return new Response(
      new ReadableStream({
        start(controle) {
          for (const p of pedacos) controle.enqueue(codificador.encode(p));
          if (fechar) controle.close();
          else sinal.addEventListener("abort", () => controle.error(new Error("abortado")), { once: true });
        },
      }),
      { status: 200 },
    );
  };
}

const assentar = () => new Promise((resolver) => setTimeout(resolver, 5));

describe("AnalisadorDeSse", () => {
  it("lê o evento e os dados de um bloco completo", () => {
    expect(new AnalisadorDeSse().alimentar(dado(evento("status", "Conectado")))).toEqual([
      { evento: "status", dados: JSON.stringify(evento("status", "Conectado")) },
    ]);
  });

  it("junta um bloco que chegou partido ao meio, em qualquer ponto", () => {
    const texto = dado(evento("qr", "2@QR"), "qr") + dado(evento("status", "Conectado"));
    for (let corte = 1; corte < texto.length; corte++) {
      const analisador = new AnalisadorDeSse();
      const blocos = [...analisador.alimentar(texto.slice(0, corte)), ...analisador.alimentar(texto.slice(corte))];
      expect(blocos.map((b) => b.evento)).toEqual(["qr", "status"]);
    }
  });

  it("aceita fim de linha do Windows e ignora comentários e blocos sem dados", () => {
    const blocos = new AnalisadorDeSse().alimentar(`: ping\r\n\r\nevent: status\r\ndata: {"a":1}\r\n\r\nevent: vazio\n\n`);
    expect(blocos).toEqual([{ evento: "status", dados: '{"a":1}' }]);
  });
});

describe("lerEvento", () => {
  it("devolve o evento com a forma esperada", () => {
    expect(lerEvento({ evento: "status", dados: JSON.stringify(evento("status", "Conectado")) })).toEqual(evento("status", "Conectado"));
  });

  it("descarta o ping, JSON quebrado e o que não tem a forma esperada", () => {
    expect(lerEvento({ evento: "ping", dados: JSON.stringify(evento("ping")) })).toBeNull();
    expect(lerEvento({ evento: "x", dados: "{quebrado" })).toBeNull();
    expect(lerEvento({ evento: "x", dados: JSON.stringify({ tipo: "qr" }) })).toBeNull();
    expect(lerEvento({ evento: "x", dados: JSON.stringify({ tipo: 1, numeroId: "n1" }) })).toBeNull();
  });

  it("dados que não são texto viram null", () => {
    expect(lerEvento({ evento: "x", dados: JSON.stringify({ tipo: "status", numeroId: "n1", dados: 5 }) })?.dados).toBeNull();
  });
});

describe("EscutaDeEventos", () => {
  it("repassa os eventos da conexão e ignora o ping", async () => {
    const recebidos: EventoDeWhatsapp[] = [];
    const escuta = new EscutaDeEventos({
      abrir: async (sinal) => fluxo([dado(evento("ping"), "ping"), dado(evento("qr", "2@QR"), "qr")], { fechar: false })(sinal),
      emitir: (e) => recebidos.push(e),
      esperar: () => new Promise(() => undefined),
    });

    escuta.iniciar();
    await assentar();
    escuta.encerrar();

    expect(recebidos).toEqual([evento("qr", "2@QR")]);
  });

  it("reabre sozinha quando a conexão cai, com espera crescente que zera ao reconectar", async () => {
    const esperas: number[] = [];
    let tentativa = 0;
    const escuta = new EscutaDeEventos({
      abrir: async (sinal) => {
        tentativa++;
        if (tentativa <= 2) throw new TypeError("fetch failed"); // API fora do ar
        if (tentativa === 3) return fluxo([dado(evento("status", "Conectado"))])(sinal); // conecta e cai
        if (tentativa === 4) throw new TypeError("fetch failed");
        return new Promise<Response>(() => undefined); // fica pendurada
      },
      emitir: () => undefined,
      esperar: async (ms) => void esperas.push(ms),
    });

    escuta.iniciar();
    await assentar();
    escuta.encerrar();

    // 1ª e 2ª falham (espera 1 s, 2 s); a 3ª conecta e cai, e a espera recomeça em 1 s; a 4ª falha e a espera sobe de novo (2 s).
    expect(esperas.slice(0, 4)).toEqual([1000, 2000, 1000, 2000]);
  });

  it("sem sessão (abrir devolve null) tenta de novo depois", async () => {
    const esperas: number[] = [];
    let tentativas = 0;
    const escuta = new EscutaDeEventos({
      abrir: async () => (++tentativas < 3 ? null : new Promise<Response>(() => undefined)),
      emitir: () => undefined,
      esperar: async (ms) => void esperas.push(ms),
    });

    escuta.iniciar();
    await assentar();
    escuta.encerrar();

    expect(tentativas).toBe(3);
    expect(esperas).toEqual([1000, 2000]);
  });

  it("trata como morta a conexão que fica sem receber nada e reabre", async () => {
    let conexoes = 0;
    const escuta = new EscutaDeEventos({
      abrir: async (sinal) => {
        conexoes++;
        return fluxo([], { fechar: false })(sinal); // abre e não manda nem ping
      },
      emitir: () => undefined,
      esperar: async () => undefined,
      prazoSemDadosMs: 10,
    });

    escuta.iniciar();
    await new Promise((resolver) => setTimeout(resolver, 60));
    escuta.encerrar();

    expect(conexoes).toBeGreaterThanOrEqual(2);
  });

  it("iniciar duas vezes não abre duas conexões, e encerrar aborta a aberta", async () => {
    const abrir = vi.fn(async (sinal: AbortSignal) => fluxo([], { fechar: false })(sinal));
    const escuta = new EscutaDeEventos({ abrir, emitir: () => undefined, esperar: () => new Promise(() => undefined) });

    escuta.iniciar();
    escuta.iniciar();
    await assentar();
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(escuta.ouvindo).toBe(true);

    escuta.encerrar();
    await assentar();
    expect(escuta.ouvindo).toBe(false);
    expect(abrir.mock.calls[0]![0].aborted).toBe(true);
  });

  it("reiniciar abre uma conexão nova (empresa trocada) e não faz nada se ninguém ouve", async () => {
    const abrir = vi.fn(async (sinal: AbortSignal) => fluxo([], { fechar: false })(sinal));
    const escuta = new EscutaDeEventos({ abrir, emitir: () => undefined, esperar: () => new Promise(() => undefined) });

    escuta.reiniciar();
    await assentar();
    expect(abrir).not.toHaveBeenCalled();

    escuta.iniciar();
    await assentar();
    escuta.reiniciar();
    await assentar();
    expect(abrir).toHaveBeenCalledTimes(2);
    escuta.encerrar();
  });
});

describe("GerenteDeSessao.abrirFluxo", () => {
  function montar(fluxoFetch: typeof fetch, comLogin = true) {
    const dep: DependenciasSessao = {
      fetch: (async (url: string | URL | Request) => {
        if (String(url).endsWith("/api/auth/login")) {
          return new Response(
            JSON.stringify({ accessToken: "acesso-1", refreshToken: "refresh-1", expiraEmSegundos: 600, deveTrocarSenha: false, administrador: false, usuarioNome: "Ana", usuarioLogin: "ana", empresaAtivaId: "e1", empresas: [] }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error(`rota não prevista: ${String(url)}`);
      }) as typeof fetch,
      fetchSemPrazo: fluxoFetch,
      servidor: () => "https://erp.local",
      refreshGuardado: { ler: async () => null, gravar: async () => undefined },
      agora: () => 1_000_000,
      emitir: () => undefined,
    };
    const sessao = new GerenteDeSessao(dep);
    return { sessao, entrar: async () => comLogin && (await sessao.login("ana", "senha")) };
  }

  it("abre a conexão com o token do usuário, sem expô-lo a quem chama", async () => {
    const chamadas: Array<{ url: string; init?: RequestInit }> = [];
    const { sessao, entrar } = montar((async (url: string, init?: RequestInit) => {
      chamadas.push({ url: String(url), init });
      return new Response("", { status: 200 });
    }) as typeof fetch);
    await entrar();

    const resposta = await sessao.abrirFluxo("/api/whatsapp/eventos", new AbortController().signal);

    expect(resposta?.status).toBe(200);
    expect(chamadas[0]!.url).toBe("https://erp.local/api/whatsapp/eventos");
    expect(chamadas[0]!.init?.headers).toMatchObject({ Authorization: "Bearer acesso-1", Accept: "text/event-stream" });
  });

  it("sem sessão devolve null e não chama a rede", async () => {
    const buscar = vi.fn();
    const { sessao } = montar(buscar as unknown as typeof fetch);

    expect(await sessao.abrirFluxo("/api/whatsapp/eventos", new AbortController().signal)).toBeNull();
    expect(buscar).not.toHaveBeenCalled();
  });

  it.each(["/api/auth/login", "/health", "/api/../admin", "https://outro.site/api/x"])("recusa o caminho %s", async (caminho) => {
    const buscar = vi.fn();
    const { sessao, entrar } = montar(buscar as unknown as typeof fetch);
    await entrar();

    expect(await sessao.abrirFluxo(caminho, new AbortController().signal)).toBeNull();
    expect(buscar).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from "vitest";
import { GerenteDeSessao, type DependenciasSessao } from "../src/main/sessao";

type Rota = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
}

function sessaoApi(sufixo: string, extra: Record<string, unknown> = {}) {
  return {
    accessToken: `access-${sufixo}`,
    refreshToken: `refresh-${sufixo}`,
    expiraEmSegundos: 600,
    deveTrocarSenha: false,
    administrador: false,
    usuarioNome: "Ana Teste",
    usuarioLogin: "ana.teste",
    empresaAtivaId: "e1",
    empresas: [{ id: "e1", nome: "Empresa 1" }],
    ...extra,
  };
}

function montar(rotas: Rota, inicial: string | null = null) {
  let guardado = inicial;
  let agora = 1_000_000;
  const chamadas: { url: string; init?: RequestInit }[] = [];
  const emitir = vi.fn();
  const dep: DependenciasSessao = {
    fetch: (async (entrada: string | URL | Request, init?: RequestInit) => {
      const url = String(entrada);
      chamadas.push({ url, init });
      const r = await rotas(url, init);
      if (!r) throw new Error(`rota não prevista: ${url}`);
      return r;
    }) as typeof fetch,
    servidor: () => "https://erp.local",
    refreshGuardado: { ler: async () => guardado, gravar: async (t) => void (guardado = t) },
    agora: () => agora,
    emitir,
  };
  return {
    sessao: new GerenteDeSessao(dep),
    chamadas,
    emitir,
    guardado: () => guardado,
    avancar: (ms: number) => (agora += ms),
  };
}

const cabecalho = (init: RequestInit | undefined, nome: string) => (init?.headers as Record<string, string> | undefined)?.[nome];

describe("login", () => {
  it("guarda o refresh token, expõe só o estado e avisa a interface", async () => {
    const t = montar((url) => (url.endsWith("/api/auth/login") ? json(sessaoApi("1")) : undefined));

    const r = await t.sessao.login("ana", "senha");

    expect(r).toEqual({ ok: true });
    expect(t.guardado()).toBe("refresh-1");
    expect(t.sessao.estado()).toMatchObject({ autenticado: true, empresaAtivaId: "e1", deveTrocarSenha: false });
    expect(JSON.stringify(t.sessao.estado())).not.toContain("access-1");
    expect(JSON.stringify(t.sessao.estado())).not.toContain("refresh-1");
    expect(t.emitir).toHaveBeenCalled();
  });

  it("traduz 401 e 429 e não vaza detalhes", async () => {
    const t401 = montar(() => json({ title: "x" }, 401));
    const t429 = montar(() => json({}, 429));

    expect(await t401.sessao.login("a", "b")).toEqual({ ok: false, erro: "Usuário ou senha inválidos." });
    expect((await t429.sessao.login("a", "b")).ok).toBe(false);
    expect(t401.sessao.estado().autenticado).toBe(false);
  });

  it("informa quando não consegue conectar", async () => {
    const t = montar(() => {
      throw new Error("ECONNREFUSED 10.0.0.1");
    });

    const r = await t.sessao.login("a", "b");

    expect(r).toEqual({ ok: false, erro: "Não foi possível conectar ao servidor." });
  });
});

describe("requisições da API", () => {
  async function logado() {
    const t = montar((url) => (url.endsWith("/api/auth/login") ? json(sessaoApi("1")) : undefined));
    await t.sessao.login("ana", "senha");
    return t;
  }

  it("anexa o token e ignora Authorization vindo do renderer", async () => {
    const t = montar((url) => (url.endsWith("/api/auth/login") ? json(sessaoApi("1")) : json({ ok: true })));
    await t.sessao.login("ana", "senha");

    const r = await t.sessao.requisitar({ metodo: "GET", caminho: "/api/admin/empresas", cabecalhos: { Authorization: "Bearer roubado" } });

    expect(r.status).toBe(200);
    expect(cabecalho(t.chamadas.at(-1)?.init, "Authorization")).toBe("Bearer access-1");
  });

  it("renova e repete a chamada quando recebe 401", async () => {
    let usos = 0;
    const t = montar((url, init) => {
      if (url.endsWith("/api/auth/login")) return json(sessaoApi("1"));
      if (url.endsWith("/api/auth/refresh")) return json(sessaoApi("2"));
      usos++;
      return cabecalho(init, "Authorization") === "Bearer access-2" ? json({ ok: true }) : json({}, 401);
    });
    await t.sessao.login("ana", "senha");

    const r = await t.sessao.requisitar({ metodo: "GET", caminho: "/api/admin/empresas", cabecalhos: {} });

    expect(r.status).toBe(200);
    expect(usos).toBe(2);
    expect(t.guardado()).toBe("refresh-2");
  });

  it("renova antes de o token expirar", async () => {
    const t = montar((url) => {
      if (url.endsWith("/api/auth/login")) return json(sessaoApi("1"));
      if (url.endsWith("/api/auth/refresh")) return json(sessaoApi("2"));
      return json({ ok: true });
    });
    await t.sessao.login("ana", "senha");
    t.avancar(590_000);

    await t.sessao.requisitar({ metodo: "GET", caminho: "/api/admin/empresas", cabecalhos: {} });

    expect(t.chamadas.some((c) => c.url.endsWith("/api/auth/refresh"))).toBe(true);
  });

  it("chamadas simultâneas compartilham uma única renovação", async () => {
    const t = montar((url, init) => {
      if (url.endsWith("/api/auth/login")) return json(sessaoApi("1"));
      if (url.endsWith("/api/auth/refresh")) return json(sessaoApi("2"));
      return cabecalho(init, "Authorization") === "Bearer access-2" ? json({ ok: true }) : json({}, 401);
    });
    await t.sessao.login("ana", "senha");

    const rs = await Promise.all(
      Array.from({ length: 4 }, () => t.sessao.requisitar({ metodo: "GET", caminho: "/api/admin/usuarios", cabecalhos: {} })),
    );

    expect(rs.every((r) => r.status === 200)).toBe(true);
    expect(t.chamadas.filter((c) => c.url.endsWith("/api/auth/refresh"))).toHaveLength(1);
  });

  it("derruba a sessão quando o refresh é recusado", async () => {
    const t = montar((url) => {
      if (url.endsWith("/api/auth/login")) return json(sessaoApi("1"));
      if (url.endsWith("/api/auth/refresh")) return json({}, 401);
      return json({}, 401);
    });
    await t.sessao.login("ana", "senha");

    await t.sessao.requisitar({ metodo: "GET", caminho: "/api/admin/usuarios", cabecalhos: {} });

    expect(t.sessao.estado().autenticado).toBe(false);
    expect(t.guardado()).toBeNull();
  });

  it("bloqueia caminhos fora de /api/ e os endpoints de autenticação", async () => {
    const t = await logado();

    for (const caminho of ["/health", "/api/auth/login", "/api/auth/refresh", "/api/../x", "https://evil.example/api/x"]) {
      const r = await t.sessao.requisitar({ metodo: "GET", caminho, cabecalhos: {} });
      expect(r.status, caminho).toBe(403);
    }
  });

  it("aceita o período (de..ate) na query: os dois pontos só são travessia no caminho", async () => {
    const t = montar((url) => (url.endsWith("/api/auth/login") ? json(sessaoApi("1")) : json({ ok: true })));
    await t.sessao.login("ana", "senha");

    for (const caminho of ["/api/encomendas?filtro=previsao%3A2026-11-22..2026-12-26", "/api/vendas?filtro=data:2026-11-30..2026-11-30&pagina=1"]) {
      const r = await t.sessao.requisitar({ metodo: "GET", caminho, cabecalhos: {} });
      expect(r.status, caminho).toBe(200);
      expect(t.chamadas.at(-1)?.url).toBe(`https://erp.local${caminho}`);
    }
  });

  it("bloqueia travessia no caminho mesmo codificada ou disfarçada", async () => {
    const t = await logado();

    for (const caminho of ["/api/%2e%2e/x", "/api/.%2E/x?a=1", "/api/x/%2e%2e%2fauth/login", "/api\\..\\x", "/api/.\t./x", "/api/%zz", "/api/x/..?a=1"]) {
      const r = await t.sessao.requisitar({ metodo: "GET", caminho, cabecalhos: {} });
      expect(r.status, caminho).toBe(403);
    }
  });
});

describe("restaurar e sair", () => {
  it("restaura a sessão pelo refresh token guardado", async () => {
    const t = montar((url) => (url.endsWith("/api/auth/refresh") ? json(sessaoApi("9")) : undefined), "refresh-antigo");

    await t.sessao.restaurar();

    expect(t.sessao.estado().autenticado).toBe(true);
    expect(t.guardado()).toBe("refresh-9");
  });

  it("sair apaga tudo localmente mesmo sem rede", async () => {
    const t = montar((url) => {
      if (url.endsWith("/api/auth/login")) return json(sessaoApi("1"));
      throw new Error("sem rede");
    });
    await t.sessao.login("ana", "senha");

    await t.sessao.sair();

    expect(t.sessao.estado().autenticado).toBe(false);
    expect(t.guardado()).toBeNull();
  });

  it("troca de senha com sucesso atualiza o estado", async () => {
    const t = montar((url) => {
      if (url.endsWith("/api/auth/login")) return json(sessaoApi("1", { deveTrocarSenha: true }));
      if (url.endsWith("/api/auth/trocar-senha")) return json(sessaoApi("2"));
      return undefined;
    });
    await t.sessao.login("ana", "temporaria");
    expect(t.sessao.estado().deveTrocarSenha).toBe(true);

    const r = await t.sessao.trocarSenha("temporaria", "NovaSenha-123");

    expect(r.ok).toBe(true);
    expect(t.sessao.estado().deveTrocarSenha).toBe(false);
  });
});

describe("sessão já aberta", () => {
  const rotas: Rota = (url) => {
    if (url.endsWith("/api/auth/login")) return json(sessaoApi("1"));
    if (url.endsWith("/api/auth/refresh")) return json(sessaoApi("2", { usuarioFotoUrl: "https://fotos/ana.jpg" }));
    if (url.endsWith("/api/auth/trocar-senha")) return json(sessaoApi("3"));
    return undefined;
  };

  it("recarregar traz o que mudou na sessão, como a foto", async () => {
    const t = montar(rotas);
    await t.sessao.login("ana", "senha");

    await t.sessao.recarregar();

    expect(t.sessao.estado().usuarioFotoUrl).toBe("https://fotos/ana.jpg");
  });

  it("renova o token vencido antes de trocar a senha, para não parecer senha errada", async () => {
    const t = montar(rotas);
    await t.sessao.login("ana", "senha");
    t.avancar(11 * 60_000);

    await t.sessao.trocarSenha("atual", "NovaSenha-123");

    const troca = t.chamadas.find((c) => c.url.endsWith("/api/auth/trocar-senha"));
    expect(cabecalho(troca?.init, "Authorization")).toBe("Bearer access-2");
  });
});

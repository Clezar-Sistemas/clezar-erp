import type { EstadoSessao, RequisicaoApi, RespostaApi, ResultadoAcao, SessaoAutenticada } from "@comum/tipos";

export interface DependenciasSessao {
  fetch: typeof fetch;
  /** Para conexões que ficam abertas (eventos ao vivo): sem o prazo de 30 s das chamadas comuns. Sem isto, usa `fetch`. */
  fetchSemPrazo?: typeof fetch;
  servidor(): string | null;
  refreshGuardado: { ler(): Promise<string | null>; gravar(token: string | null): Promise<void> };
  agora(): number;
  emitir(estado: EstadoSessao): void;
}

interface ProblemaApi {
  title?: string;
}

const MARGEM_EXPIRACAO_MS = 30_000;

const SEM_SESSAO: Omit<EstadoSessao, "servidor"> = {
  autenticado: false,
  usuarioNome: "",
  usuarioLogin: "",
  usuarioFotoUrl: null,
  deveTrocarSenha: false,
  administrador: false,
  empresaAtivaId: null,
  empresas: [],
};

/**
 * O que o renderer pode pedir: só /api/, sem os endpoints de autenticação e sem travessia. A regra vale para o caminho,
 * não para a query (o filtro de período vai como `de..ate`). O caminho é decodificado antes, porque o `fetch` trata
 * `%2e%2e` como `..`; barra invertida e caracteres de controle também são recusados, porque ele os reescreve ou descarta.
 */
function caminhoPermitido(caminho: string): boolean {
  if (/[\u0000-\u001f]/.test(caminho)) return false;
  let rota: string;
  try {
    rota = decodeURIComponent(caminho.split(/[?#]/, 1)[0]!);
  } catch {
    return false;
  }
  return rota.startsWith("/api/") && !rota.startsWith("/api/auth/") && !rota.includes("..") && !rota.includes("\\");
}

/**
 * Sessão do usuário, mantida só no processo principal. O renderer nunca vê access nem refresh token:
 * ele pede ações (login, trocar senha...) e requisições, e o processo principal anexa a credencial.
 */
export class GerenteDeSessao {
  private accessToken: string | null = null;
  private expiraEm = 0;
  private refreshToken: string | null = null;
  private dados: Omit<EstadoSessao, "servidor"> = SEM_SESSAO;
  private renovacao: Promise<boolean> | null = null;

  constructor(private readonly dep: DependenciasSessao) {}

  estado(): EstadoSessao {
    return { servidor: this.dep.servidor(), ...this.dados };
  }

  /** Ao abrir o app: tenta continuar a sessão anterior pelo refresh token guardado. */
  async restaurar(): Promise<void> {
    this.refreshToken = await this.dep.refreshGuardado.ler();
    if (this.refreshToken && this.dep.servidor()) {
      await this.renovar();
    }
  }

  async login(login: string, senha: string): Promise<ResultadoAcao> {
    return this.acaoDeSessao("/api/auth/login", { login, senha }, false, {
      401: "Usuário ou senha inválidos.",
      429: "Muitas tentativas. Aguarde um minuto e tente novamente.",
    });
  }

  async trocarSenha(senhaAtual: string, novaSenha: string): Promise<ResultadoAcao> {
    return this.acaoDeSessao("/api/auth/trocar-senha", { senhaAtual, novaSenha }, true, {
      401: "A senha atual está incorreta.",
      429: "Muitas tentativas. Aguarde um minuto e tente novamente.",
    });
  }

  async selecionarEmpresa(empresaId: string): Promise<ResultadoAcao> {
    return this.acaoDeSessao("/api/auth/empresa", { empresaId }, true, { 403: "Você não tem acesso a esta empresa." });
  }

  /** A sessão de novo, com o que mudou nela desde a entrada (a foto). */
  async recarregar(): Promise<void> {
    await this.renovar();
  }

  async sair(): Promise<void> {
    const refresh = this.refreshToken;
    this.limpar();
    const base = this.dep.servidor();
    if (refresh && base) {
      try {
        await this.dep.fetch(`${base}/api/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: refresh }),
        });
      } catch {
        // Sem rede: a sessão local já foi apagada; o token expira sozinho no servidor.
      }
    }
  }

  /** Executa uma chamada de negócio em nome do usuário, renovando o token se preciso. */
  async requisitar(req: RequisicaoApi): Promise<RespostaApi> {
    const base = this.dep.servidor();
    if (!base) return erro(503, "Servidor não configurado.");
    if (!caminhoPermitido(req.caminho)) {
      return erro(403, "Caminho não permitido.");
    }

    if (this.accessToken && this.dep.agora() >= this.expiraEm - MARGEM_EXPIRACAO_MS) {
      await this.renovar();
    }

    let resposta = await this.enviar(base, req);
    if (resposta.status === 401 && this.refreshToken && (await this.renovar())) {
      resposta = await this.enviar(base, req);
    }
    return resposta;
  }

  /**
   * Abre uma conexão de eventos ao vivo (SSE) em nome do usuário. O token fica aqui: o renderer só recebe os eventos.
   * Devolve null sem sessão ou com caminho não permitido; quem chama decide se tenta de novo.
   */
  async abrirFluxo(caminho: string, sinal: AbortSignal): Promise<Response | null> {
    const base = this.dep.servidor();
    if (!base || !caminhoPermitido(caminho)) return null;

    if (this.accessToken && this.dep.agora() >= this.expiraEm - MARGEM_EXPIRACAO_MS) {
      await this.renovar();
    }
    if (!this.accessToken) return null;

    const abrir = () =>
      (this.dep.fetchSemPrazo ?? this.dep.fetch)(`${base}${caminho}`, {
        headers: { Authorization: `Bearer ${this.accessToken}`, Accept: "text/event-stream" },
        signal: sinal,
      });
    let resposta = await abrir();
    if (resposta.status === 401 && this.refreshToken && (await this.renovar())) {
      resposta = await abrir();
    }
    return resposta;
  }

  private async enviar(base: string, req: RequisicaoApi): Promise<RespostaApi> {
    const cabecalhos: Record<string, string> = {};
    for (const [nome, valor] of Object.entries(req.cabecalhos)) {
      if (!["authorization", "host", "cookie"].includes(nome.toLowerCase())) cabecalhos[nome] = valor;
    }
    if (this.accessToken) cabecalhos["Authorization"] = `Bearer ${this.accessToken}`;

    try {
      const r = await this.dep.fetch(`${base}${req.caminho}`, {
        method: req.metodo,
        headers: cabecalhos,
        body: req.corpo === undefined || req.metodo === "GET" || req.metodo === "HEAD" ? undefined : req.corpo,
      });
      return { status: r.status, cabecalhos: Object.fromEntries(r.headers.entries()), corpo: await r.text() };
    } catch {
      return erro(503, "Não foi possível conectar ao servidor.");
    }
  }

  /** Uma renovação por vez: chamadas simultâneas esperam a mesma (o refresh token gira a cada uso). */
  private renovar(): Promise<boolean> {
    this.renovacao ??= this.executarRenovacao().finally(() => {
      this.renovacao = null;
    });
    return this.renovacao;
  }

  private async executarRenovacao(): Promise<boolean> {
    const base = this.dep.servidor();
    if (!this.refreshToken || !base) return false;
    try {
      const r = await this.dep.fetch(`${base}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });
      if (r.ok) {
        this.aplicar((await r.json()) as SessaoAutenticada);
        return true;
      }
      if (r.status === 401) this.limpar();
      return false;
    } catch {
      return false; // sem rede não derruba a sessão: tenta de novo na próxima chamada
    }
  }

  private async acaoDeSessao(
    caminho: string,
    corpo: unknown,
    autenticada: boolean,
    mensagens: Record<number, string>,
  ): Promise<ResultadoAcao> {
    const base = this.dep.servidor();
    if (!base) return { ok: false, erro: "Configure o endereço do servidor." };

    // Token vencido daria 401, que aqui se confunde com "senha atual incorreta".
    if (autenticada && this.accessToken && this.dep.agora() >= this.expiraEm - MARGEM_EXPIRACAO_MS) {
      await this.renovar();
    }

    try {
      const cabecalhos: Record<string, string> = { "Content-Type": "application/json" };
      if (autenticada && this.accessToken) cabecalhos["Authorization"] = `Bearer ${this.accessToken}`;

      const r = await this.dep.fetch(`${base}${caminho}`, { method: "POST", headers: cabecalhos, body: JSON.stringify(corpo) });
      if (r.ok) {
        this.aplicar((await r.json()) as SessaoAutenticada);
        return { ok: true };
      }
      if (mensagens[r.status]) return { ok: false, erro: mensagens[r.status] as string };
      const problema = (await r.json().catch(() => ({}))) as ProblemaApi;
      return { ok: false, erro: problema.title ?? `Erro ${r.status} no servidor.` };
    } catch {
      return { ok: false, erro: "Não foi possível conectar ao servidor." };
    }
  }

  private aplicar(sessao: SessaoAutenticada): void {
    this.accessToken = sessao.accessToken;
    this.expiraEm = this.dep.agora() + Number(sessao.expiraEmSegundos) * 1000;
    this.refreshToken = sessao.refreshToken;
    this.guardar(sessao.refreshToken);
    this.dados = {
      autenticado: true,
      usuarioNome: sessao.usuarioNome,
      usuarioLogin: sessao.usuarioLogin,
      usuarioFotoUrl: sessao.usuarioFotoUrl ?? null,
      deveTrocarSenha: sessao.deveTrocarSenha,
      administrador: sessao.administrador,
      empresaAtivaId: sessao.empresaAtivaId ?? null,
      empresas: sessao.empresas,
    };
    this.dep.emitir(this.estado());
  }

  /** Falha ao gravar não derruba a sessão: ela segue válida em memória. */
  private guardar(token: string | null): void {
    this.dep.refreshGuardado.gravar(token).catch(() => undefined);
  }

  private limpar(): void {
    this.accessToken = null;
    this.expiraEm = 0;
    this.refreshToken = null;
    this.guardar(null);
    this.dados = SEM_SESSAO;
    this.dep.emitir(this.estado());
  }
}

function erro(status: number, mensagem: string): RespostaApi {
  return { status, cabecalhos: { "content-type": "application/json" }, corpo: JSON.stringify({ status, title: mensagem }) };
}

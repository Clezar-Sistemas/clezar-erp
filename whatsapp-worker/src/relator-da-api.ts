import type { EventoParaApi, MensagemParaApi, Relator, RelatorDeMensagens, RespostaDaApi } from "./tipos.js";

export interface OpcoesDoRelator {
  urlDaApi: string;
  segredo: string;
  buscar?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
  /** Tentativas para os avisos que a API não pode perder (resultado de envio, pronto, desconectado). */
  tentativas?: number;
  prazoMs?: number;
}

const CABECALHO_DO_SEGREDO = "X-Worker-Segredo";

/**
 * Conta à API o que aconteceu. O QR não tem nova tentativa (o WhatsApp gera outro em segundos); o resto tenta de novo com espera
 * crescente, porque a API pode estar reiniciando. O QR nunca vai para o log.
 */
export class RelatorDaApi implements Relator, RelatorDeMensagens {
  private readonly buscar: typeof fetch;
  private readonly esperar: (ms: number) => Promise<void>;
  private readonly tentativas: number;
  private readonly prazoMs: number;

  constructor(private readonly opcoes: OpcoesDoRelator) {
    this.buscar = opcoes.buscar ?? fetch;
    this.esperar = opcoes.esperar ?? ((ms) => new Promise((resolver) => setTimeout(resolver, ms)));
    this.tentativas = opcoes.tentativas ?? 5;
    this.prazoMs = opcoes.prazoMs ?? 10_000;
  }

  async relatar(evento: EventoParaApi): Promise<RespostaDaApi> {
    const resposta = await this.insistir("eventos", evento, evento.tipo === "qr" ? 1 : this.tentativas);
    if (resposta === "erro") console.error(`[api] Não consegui avisar "${evento.tipo}" do número ${evento.numeroId}.`);
    return resposta;
  }

  async relatarMensagem(mensagem: MensagemParaApi): Promise<RespostaDaApi> {
    const resposta = await this.insistir("mensagens", mensagem, this.tentativas);
    if (resposta === "erro") console.error(`[api] Não consegui entregar uma mensagem do número ${mensagem.numeroId}.`);
    return resposta;
  }

  private async insistir(rota: string, corpo: object, maximo: number): Promise<RespostaDaApi> {
    for (let tentativa = 1; tentativa <= maximo; tentativa++) {
      const resposta = await this.tentar(rota, corpo);
      if (resposta !== "erro") return resposta;
      if (tentativa < maximo) await this.esperar(1000 * 2 ** (tentativa - 1));
    }
    return "erro";
  }

  private async tentar(rota: string, corpo: object): Promise<RespostaDaApi> {
    try {
      const resposta = await this.buscar(new URL(`/api/interno/whatsapp/${rota}`, this.opcoes.urlDaApi), {
        method: "POST",
        headers: { "Content-Type": "application/json", [CABECALHO_DO_SEGREDO]: this.opcoes.segredo },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(this.prazoMs),
      });
      if (resposta.ok) return "ok";
      // 404: a API não conhece esse número. Qualquer outro erro (401 do segredo, 400, 5xx) pode se resolver; tenta de novo.
      return resposta.status === 404 ? "desconhecido" : "erro";
    } catch {
      return "erro";
    }
  }
}

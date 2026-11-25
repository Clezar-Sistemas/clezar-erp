import type {
  ArmazemDeSessoes,
  ChaveDaSessao,
  EventoParaApi,
  FabricaDeSessao,
  FotoBaixada,
  MensagemParaApi,
  Relator,
  RelatorDeMensagens,
  RespostaDaApi,
  RetornosDaSessao,
  SessaoDoWhatsapp,
} from "../src/tipos.js";

export const EMPRESA = "11111111-1111-4111-8111-111111111111";
export const NUMERO = "22222222-2222-4222-8222-222222222222";
export const MENSAGEM = "33333333-3333-4333-8333-333333333333";
export const CHAVE: ChaveDaSessao = { empresaId: EMPRESA, numeroId: NUMERO };

/** Remetente de mentira: anota cada passo na ordem em que aconteceu. */
export class RemetenteFalso {
  passos: string[] = [];
  falharEm: "digitando" | "enviar" | "foto" | null = null;

  async digitando(destino: string): Promise<void> {
    this.passos.push(`digitando:${destino}`);
    if (this.falharEm === "digitando") throw new Error("Esse número não tem WhatsApp.");
  }

  async enviar(destino: string, texto: string): Promise<void> {
    this.passos.push(`enviar:${destino}:${texto}`);
    if (this.falharEm === "enviar") throw new Error("Falha ao enviar.");
  }

  async enviarFoto(destino: string, foto: FotoBaixada): Promise<void> {
    this.passos.push(`foto:${destino}:${foto.nome}`);
    if (this.falharEm === "foto") throw new Error("Falha ao enviar a foto.");
  }
}

export class SessaoFalsa extends RemetenteFalso implements SessaoDoWhatsapp {
  iniciada = false;
  encerrada = false;
  parada = false;
  falharAoIniciar: Error | null = null;

  constructor(
    readonly chave: ChaveDaSessao,
    readonly retornos: RetornosDaSessao,
  ) {
    super();
  }

  async iniciar(): Promise<void> {
    this.iniciada = true;
    if (this.falharAoIniciar) throw this.falharAoIniciar;
  }

  async encerrar(): Promise<void> {
    this.encerrada = true;
  }

  async parar(): Promise<void> {
    this.parada = true;
  }
}

export class FabricaFalsa implements FabricaDeSessao {
  criadas: SessaoFalsa[] = [];
  falharAoIniciar: Error | null = null;

  criar(chave: ChaveDaSessao, retornos: RetornosDaSessao): SessaoDoWhatsapp {
    const sessao = new SessaoFalsa(chave, retornos);
    sessao.falharAoIniciar = this.falharAoIniciar;
    this.criadas.push(sessao);
    return sessao;
  }
}

export class RelatorFalso implements Relator, RelatorDeMensagens {
  eventos: EventoParaApi[] = [];
  mensagens: MensagemParaApi[] = [];

  async relatarMensagem(mensagem: MensagemParaApi): Promise<RespostaDaApi> {
    this.mensagens.push(mensagem);
    return this.resposta;
  }
  resposta: RespostaDaApi = "ok";

  async relatar(evento: EventoParaApi): Promise<RespostaDaApi> {
    this.eventos.push(evento);
    return this.resposta;
  }

  tipos(): string[] {
    return this.eventos.map((e) => e.tipo);
  }
}

export class ArmazemFalso implements ArmazemDeSessoes {
  salvas: ChaveDaSessao[] = [];
  apagadas: ChaveDaSessao[] = [];

  async listar(): Promise<ChaveDaSessao[]> {
    return this.salvas;
  }

  async apagar(chave: ChaveDaSessao): Promise<void> {
    this.apagadas.push(chave);
  }
}

/** Deixa o que está agendado (promessas) terminar. */
export const assentar = (): Promise<void> => new Promise((resolver) => setTimeout(resolver, 0));

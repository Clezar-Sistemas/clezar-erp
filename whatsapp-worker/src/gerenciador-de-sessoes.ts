import { FilaDeEnvio, OPCOES_PADRAO, type OpcoesDaFila } from "./fila-de-envio.js";
import {
  ErroDeSessao,
  type ArmazemDeSessoes,
  type ChaveDaSessao,
  type FabricaDeSessao,
  type MensagemDaConversa,
  type PedidoDeEnvio,
  type Relator,
  type RelatorDeMensagens,
  type SessaoDoWhatsapp,
} from "./tipos.js";

interface SessaoAberta {
  chave: ChaveDaSessao;
  sessao: SessaoDoWhatsapp;
  fila: FilaDeEnvio;
  pronta: boolean;
  criadaEm: number;
  /** O telefone da conta, depois de pronta. */
  telefone?: string;
  /** O QR mais recente e quando chegou: quem pede de novo para conectar recebe este, sem abrir outro navegador. */
  ultimoQr?: { texto: string; em: number };
  /** Entrega das mensagens à API, uma de cada vez, na ordem em que passaram. */
  entregas: Promise<void>;
}

/** Um QR do WhatsApp vale uns 20 s; passado isso é melhor recomeçar a sessão do que mostrar um código morto. */
export const VALIDADE_DO_QR_MS = 40_000;

/** Uma sessão do WhatsApp por número, cada uma com a sua fila. Conta tudo à API pelo relator. */
export class GerenciadorDeSessoes {
  private readonly abertas = new Map<string, SessaoAberta>();

  constructor(
    private readonly fabrica: FabricaDeSessao,
    private readonly armazem: ArmazemDeSessoes,
    private readonly relator: Relator & RelatorDeMensagens,
    private readonly opcoesDaFila: OpcoesDaFila = OPCOES_PADRAO,
    private readonly agora: () => number = Date.now,
  ) {}

  get quantidade(): number {
    return this.abertas.size;
  }

  /**
   * Abre a sessão do número e volta logo: o QR e o "pronto" chegam depois, como avisos à API. Pedir de novo para um número que já
   * tem sessão não abre outra: devolve à API o que ela precisa (o "pronto", ou o QR atual; se o QR já envelheceu, recomeça a sessão
   * para gerar um novo). Sem isso, quem abre a tela depois do primeiro QR ficava esperando um código que nunca mais vinha.
   */
  iniciar(chave: ChaveDaSessao): void {
    const existente = this.abertas.get(chave.numeroId);
    if (existente) {
      this.retomar(existente);
      return;
    }

    const aberta: SessaoAberta = {
      chave,
      pronta: false,
      entregas: Promise.resolve(),
      criadaEm: this.agora(),
      sessao: undefined as unknown as SessaoDoWhatsapp,
      fila: undefined as unknown as FilaDeEnvio,
    };
    aberta.sessao = this.fabrica.criar(chave, {
      aoReceberQr: (qr) => {
        aberta.ultimoQr = { texto: qr, em: this.agora() };
        void this.relatar(chave, "qr", { dados: qr });
      },
      aoFicarPronta: (telefone) => {
        aberta.pronta = true;
        aberta.telefone = telefone;
        void this.relatar(chave, "pronto", { dados: telefone });
      },
      aoDesconectar: (motivo) => void this.aoDesconectar(aberta, motivo),
      aoPassarMensagem: (leitura) => this.entregar(aberta, leitura),
    });
    aberta.fila = new FilaDeEnvio(
      aberta.sessao,
      (pedido, resultado) =>
        this.relatar(chave, resultado.ok ? "enviada" : resultado.parcial ? "parcial" : "falhou", { mensagemId: pedido.mensagemId, dados: resultado.erro }),
      this.opcoesDaFila,
    );
    this.abertas.set(chave.numeroId, aberta);

    aberta.sessao.iniciar().catch((erro: unknown) => {
      void this.aoDesconectar(aberta, erro instanceof Error ? erro.message : "Não foi possível abrir o WhatsApp.");
    });
  }

  private retomar(aberta: SessaoAberta): void {
    if (aberta.pronta) {
      void this.relatar(aberta.chave, "pronto", { dados: aberta.telefone ?? "" });
    } else if (aberta.ultimoQr && this.agora() - aberta.ultimoQr.em < VALIDADE_DO_QR_MS) {
      void this.relatar(aberta.chave, "qr", { dados: aberta.ultimoQr.texto });
    } else if (!aberta.ultimoQr && this.agora() - aberta.criadaEm < VALIDADE_DO_QR_MS) {
      // O navegador ainda está abrindo e o primeiro QR vem a caminho: recomeçar agora só atrasaria.
    } else {
      void this.recomecar(aberta);
    }
  }

  /** Fecha a sessão parada (sem QR novo) e abre outra do zero. A conta, se já estava ligada, continua ligada: a pasta da sessão fica. */
  private async recomecar(aberta: SessaoAberta): Promise<void> {
    if (this.abertas.get(aberta.chave.numeroId) !== aberta) return;
    this.abertas.delete(aberta.chave.numeroId);
    await aberta.fila.parar("A sessão foi reiniciada.");
    await aberta.sessao.parar().catch(() => undefined);
    this.iniciar(aberta.chave);
  }

  /** Sai da conta e esquece a sessão. */
  async encerrar(chave: ChaveDaSessao): Promise<void> {
    const aberta = this.abertas.get(chave.numeroId);
    if (!aberta) {
      await this.armazem.apagar(chave);
      await this.relatar(chave, "desconectado", { dados: "Sessão encerrada." });
      return;
    }
    this.abertas.delete(chave.numeroId);
    await aberta.fila.parar("A sessão foi encerrada.");
    await aberta.sessao.encerrar().catch(() => undefined);
    await this.armazem.apagar(chave);
    await this.relatar(chave, "desconectado", { dados: "Sessão encerrada." });
  }

  /** Põe a mensagem na fila do número. Sem sessão pronta, recusa: a API segura a mensagem e tenta depois. */
  enviar(chave: ChaveDaSessao, pedido: PedidoDeEnvio): void {
    const aberta = this.abertas.get(chave.numeroId);
    if (!aberta || aberta.chave.empresaId !== chave.empresaId) throw new ErroDeSessao("Esse número não tem sessão aberta.");
    if (!aberta.pronta) throw new ErroDeSessao("Esse número ainda não terminou de conectar.");
    aberta.fila.enfileirar(pedido);
  }

  /** Ao ligar: reabre as sessões que estavam salvas em disco. */
  async restaurar(): Promise<number> {
    const salvas = await this.armazem.listar();
    for (const chave of salvas) this.iniciar(chave);
    return salvas.length;
  }

  /** Ao desligar: fecha todos os navegadores, mantendo as sessões salvas para reabrir no próximo início. */
  async pararTudo(): Promise<void> {
    const todas = [...this.abertas.values()];
    this.abertas.clear();
    await Promise.all(
      todas.map(async (aberta) => {
        await aberta.fila.parar("O serviço de WhatsApp foi reiniciado.");
        await aberta.sessao.parar().catch(() => undefined);
      }),
    );
  }

  private entregar(aberta: SessaoAberta, leitura: Promise<MensagemDaConversa | null>): void {
    // Já começa a observar a leitura: uma falha enquanto espera a vez não pode derrubar o processo.
    const lida = leitura.catch((erro: unknown) => {
      // Só o motivo: o conteúdo da conversa nunca vai para o log.
      console.warn(`[sessao] Não consegui ler uma mensagem do número ${aberta.chave.numeroId}: ${erro instanceof Error ? erro.message : "erro"}`);
      return null;
    });
    aberta.entregas = aberta.entregas.then(async () => {
      const mensagem = await lida;
      if (mensagem) await this.relator.relatarMensagem({ ...aberta.chave, ...mensagem });
    });
  }

  private async aoDesconectar(aberta: SessaoAberta, motivo: string): Promise<void> {
    aberta.pronta = false;
    // Já foi encerrada de propósito (ou substituída): nada a avisar.
    if (this.abertas.get(aberta.chave.numeroId) !== aberta) return;
    // O motivo só aparece aqui: sem este registro, quem olha a tela vê "desconectou" sem saber por quê. (Nunca é o QR.)
    console.warn(`[sessao] O número ${aberta.chave.numeroId} desconectou: ${motivo}`);
    this.abertas.delete(aberta.chave.numeroId);
    await aberta.fila.parar("O número desconectou.");
    await aberta.sessao.parar().catch(() => undefined);
    await this.relatar(aberta.chave, "desconectado", { dados: motivo });
  }

  private async relatar(
    chave: ChaveDaSessao,
    tipo: Parameters<Relator["relatar"]>[0]["tipo"],
    extra: { mensagemId?: string; dados?: string },
  ): Promise<void> {
    const resposta = await this.relator.relatar({ empresaId: chave.empresaId, numeroId: chave.numeroId, tipo, ...extra });
    // A API não conhece mais o número (foi apagado): a sessão guardada não serve para nada.
    if (resposta === "desconhecido" && this.abertas.has(chave.numeroId)) await this.encerrarSemAvisar(chave);
  }

  private async encerrarSemAvisar(chave: ChaveDaSessao): Promise<void> {
    const aberta = this.abertas.get(chave.numeroId);
    if (!aberta) return;
    this.abertas.delete(chave.numeroId);
    await aberta.fila.parar("O número não existe mais.");
    await aberta.sessao.encerrar().catch(() => undefined);
    await this.armazem.apagar(chave);
  }
}

import type { BaixadorDeFotos, FotoBaixada, PedidoDeEnvio, Remetente, ResultadoDoEnvio } from "./tipos.js";

export interface OpcoesDaFila {
  /** Menor e maior espera antes de cada envio, em ms (ADR 0018: de 1 a 5 s). */
  minimoMs: number;
  maximoMs: number;
  /** Quantos envios já feitos lembrar, para não reenviar o que a API repetir. */
  memoriaDeEnviados: number;
  esperar: (ms: number) => Promise<void>;
  /** Sorteia um valor em [minimo, maximo]. */
  sortear: (minimo: number, maximo: number) => number;
  /** Baixa as fotos de uma mensagem. Sem isto, mensagem com foto falha. */
  baixar?: BaixadorDeFotos;
}

export const OPCOES_PADRAO: OpcoesDaFila = {
  minimoMs: 1000,
  maximoMs: 5000,
  memoriaDeEnviados: 1000,
  esperar: (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
  sortear: (minimo, maximo) => minimo + Math.random() * (maximo - minimo),
};

/**
 * A fila de um número: manda **uma mensagem por vez**, na ordem. Antes de cada envio mostra "digitando" e espera um tempo aleatório
 * (de 1 a 5 s), para o número se comportar como uma pessoa e não como um robô (ADR 0018). Mensagem com fotos sai em partes (o texto e
 * depois cada foto), cada uma com o seu "digitando" e a sua espera. As fotos são baixadas antes de tudo: se alguma falha, nada é enviado.
 */
const motivoDe = (erro: unknown): string => (erro instanceof Error ? erro.message : "O envio falhou.");

export class FilaDeEnvio {
  private readonly pendentes: PedidoDeEnvio[] = [];
  private readonly emAndamento = new Set<string>();
  private readonly enviados = new Set<string>();
  private rodando = false;
  private parada = false;

  constructor(
    private readonly remetente: Remetente,
    private readonly aoTerminar: (pedido: PedidoDeEnvio, resultado: ResultadoDoEnvio) => Promise<void> | void,
    private readonly opcoes: OpcoesDaFila = OPCOES_PADRAO,
  ) {}

  get tamanho(): number {
    return this.pendentes.length + (this.rodando ? 1 : 0);
  }

  /**
   * Põe na fila. A API pode repetir o pedido (a resposta dela se perdeu, ou a varredura devolveu o que parecia preso): o que já está
   * na fila é ignorado e o que já foi enviado é só confirmado de novo, nunca enviado duas vezes.
   */
  enfileirar(pedido: PedidoDeEnvio): void {
    if (this.parada || this.emAndamento.has(pedido.mensagemId)) return;
    if (this.enviados.has(pedido.mensagemId)) {
      void this.avisar(pedido, { ok: true });
      return;
    }
    this.emAndamento.add(pedido.mensagemId);
    this.pendentes.push(pedido);
    void this.bombear();
  }

  /** Para a fila: o que não saiu volta à API como falha (a API devolve para a fila dela). */
  async parar(motivo: string): Promise<void> {
    this.parada = true;
    const sobras = this.pendentes.splice(0);
    for (const pedido of sobras) {
      this.emAndamento.delete(pedido.mensagemId);
      await this.avisar(pedido, { ok: false, erro: motivo });
    }
  }

  private async bombear(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      let pedido: PedidoDeEnvio | undefined;
      while ((pedido = this.pendentes.shift())) {
        const resultado = await this.enviar(pedido);
        this.emAndamento.delete(pedido.mensagemId);
        if (resultado.ok) this.lembrar(pedido.mensagemId);
        await this.avisar(pedido, resultado);
      }
    } finally {
      this.rodando = false;
    }
  }

  private async enviar(pedido: PedidoDeEnvio): Promise<ResultadoDoEnvio> {
    const fotos: FotoBaixada[] = [];
    for (const [i, url] of pedido.fotos.entries()) {
      try {
        if (!this.opcoes.baixar) throw new Error("Envio de fotos não configurado.");
        fotos.push(await this.opcoes.baixar(url));
      } catch (erro) {
        return { ok: false, erro: `Não foi possível baixar a foto ${i + 1}: ${motivoDe(erro)}` };
      }
    }

    const partes: Array<{ descricao: string; enviar: () => Promise<void> }> = [];
    if (pedido.texto.trim() !== "") partes.push({ descricao: "o texto", enviar: () => this.remetente.enviar(pedido.destino, pedido.texto) });
    fotos.forEach((foto, i) => partes.push({ descricao: `a foto ${i + 1}`, enviar: () => this.remetente.enviarFoto(pedido.destino, foto) }));

    let enviadas = 0;
    for (const parte of partes) {
      try {
        await this.remetente.digitando(pedido.destino);
        await this.opcoes.esperar(this.opcoes.sortear(this.opcoes.minimoMs, this.opcoes.maximoMs));
        await parte.enviar();
        enviadas++;
      } catch (erro) {
        // Se já saiu alguma parte, repetir a mensagem inteira repetiria o que o cliente já recebeu.
        return enviadas === 0
          ? { ok: false, erro: motivoDe(erro) }
          : { ok: false, parcial: true, erro: `Já foi enviado até ${enviadas === 1 ? "a 1ª parte" : `a ${enviadas}ª parte`}, mas ${parte.descricao} falhou: ${motivoDe(erro)}` };
      }
    }
    return { ok: true };
  }

  private lembrar(mensagemId: string): void {
    this.enviados.add(mensagemId);
    if (this.enviados.size > this.opcoes.memoriaDeEnviados) {
      const maisAntigo = this.enviados.values().next().value;
      if (maisAntigo !== undefined) this.enviados.delete(maisAntigo);
    }
  }

  private async avisar(pedido: PedidoDeEnvio, resultado: ResultadoDoEnvio): Promise<void> {
    try {
      await this.aoTerminar(pedido, resultado);
    } catch {
      // Quem recebe o aviso cuida das próprias falhas; um erro dele não pode parar a fila.
    }
  }
}

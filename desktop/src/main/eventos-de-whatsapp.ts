import type { EventoDeWhatsapp } from "@comum/tipos";

/** Um bloco do protocolo SSE: `event:` e `data:` até a linha em branco. */
export interface BlocoSse {
  evento: string;
  dados: string;
}

/**
 * Lê o texto de uma conexão SSE aos pedaços (um bloco pode chegar partido ao meio) e devolve os blocos completos.
 * Ignora comentários (linhas que começam com ":") e blocos sem dados.
 */
export class AnalisadorDeSse {
  private resto = "";

  alimentar(texto: string): BlocoSse[] {
    this.resto += texto.replace(/\r\n?/g, "\n");
    const blocos: BlocoSse[] = [];
    let fim: number;
    while ((fim = this.resto.indexOf("\n\n")) !== -1) {
      const bruto = this.resto.slice(0, fim);
      this.resto = this.resto.slice(fim + 2);
      const bloco = analisarBloco(bruto);
      if (bloco) blocos.push(bloco);
    }
    return blocos;
  }
}

function analisarBloco(bruto: string): BlocoSse | null {
  let evento = "message";
  const dados: string[] = [];
  for (const linha of bruto.split("\n")) {
    if (linha === "" || linha.startsWith(":")) continue;
    const separador = linha.indexOf(":");
    const campo = separador === -1 ? linha : linha.slice(0, separador);
    const valor = separador === -1 ? "" : linha.slice(separador + 1).replace(/^ /, "");
    if (campo === "event") evento = valor;
    else if (campo === "data") dados.push(valor);
  }
  return dados.length > 0 ? { evento, dados: dados.join("\n") } : null;
}

/** Só o que tem a forma esperada vira evento; o resto (e o `ping`, que só mantém a conexão viva) é descartado. */
export function lerEvento(bloco: BlocoSse): EventoDeWhatsapp | null {
  try {
    const valor = JSON.parse(bloco.dados) as Record<string, unknown>;
    if (typeof valor["tipo"] !== "string" || valor["tipo"] === "ping" || typeof valor["numeroId"] !== "string") return null;
    const dados = valor["dados"];
    return { tipo: valor["tipo"], numeroId: valor["numeroId"], dados: typeof dados === "string" ? dados : null };
  } catch {
    return null;
  }
}

export interface DependenciasDaEscuta {
  /** Abre a conexão de eventos. Null: sem sessão agora. */
  abrir(sinal: AbortSignal): Promise<Response | null>;
  emitir(evento: EventoDeWhatsapp): void;
  esperar(ms: number): Promise<void>;
  /** Sem receber nada (nem o ping da API) por este tempo, a conexão é tratada como morta e reaberta. */
  prazoSemDadosMs?: number;
}

const ESPERA_INICIAL_MS = 1_000;
const ESPERA_MAXIMA_MS = 30_000;
const PRAZO_SEM_DADOS_PADRAO_MS = 60_000;

/**
 * Mantém aberta a conexão de eventos de WhatsApp com a API enquanto houver quem ouça, e a reabre sozinha se cair
 * (espera crescente de 1 a 30 s). O renderer não faz rede: tudo o que chega daqui é repassado a ele por `emitir`.
 */
export class EscutaDeEventos {
  private parar: (() => void) | null = null;

  constructor(private readonly dep: DependenciasDaEscuta) {}

  get ouvindo(): boolean {
    return this.parar !== null;
  }

  /** Começa a ouvir. Repetir não abre outra conexão. */
  iniciar(): void {
    if (this.parar) return;
    const ciclo = new AbortController();
    this.parar = () => ciclo.abort();
    void this.repetir(ciclo.signal);
  }

  encerrar(): void {
    this.parar?.();
    this.parar = null;
  }

  /** A empresa ou o login mudou: os eventos antigos não valem mais, reabre já com a sessão nova. */
  reiniciar(): void {
    if (!this.parar) return;
    this.encerrar();
    this.iniciar();
  }

  private async repetir(sinal: AbortSignal): Promise<void> {
    let espera = ESPERA_INICIAL_MS;
    while (!sinal.aborted) {
      try {
        if (await this.ouvirUmaVez(sinal)) espera = ESPERA_INICIAL_MS;
      } catch {
        // Queda de rede, API reiniciando, conexão abortada pelo prazo: cai no "esperar e tentar de novo".
      }
      if (sinal.aborted) return;
      await this.dep.esperar(espera);
      espera = Math.min(espera * 2, ESPERA_MAXIMA_MS);
    }
  }

  /** Devolve true se chegou a conectar (para zerar a espera da próxima queda). */
  private async ouvirUmaVez(sinal: AbortSignal): Promise<boolean> {
    const conexao = new AbortController();
    const abortar = () => conexao.abort();
    sinal.addEventListener("abort", abortar, { once: true });
    const prazo = this.dep.prazoSemDadosMs ?? PRAZO_SEM_DADOS_PADRAO_MS;
    let vigia: ReturnType<typeof setTimeout> | undefined;
    const armar = () => {
      clearTimeout(vigia);
      vigia = setTimeout(abortar, prazo);
    };

    try {
      armar();
      const resposta = await this.dep.abrir(conexao.signal);
      if (!resposta?.ok || !resposta.body) return false;

      const leitor = resposta.body.getReader();
      const decodificador = new TextDecoder();
      const analisador = new AnalisadorDeSse();
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) return true;
        armar();
        for (const bloco of analisador.alimentar(decodificador.decode(value, { stream: true }))) {
          const evento = lerEvento(bloco);
          if (evento) this.dep.emitir(evento);
        }
      }
    } finally {
      clearTimeout(vigia);
      sinal.removeEventListener("abort", abortar);
      conexao.abort();
    }
  }
}

import type { EstadoAtualizacao } from "@comum/tipos";
import { PUBLICACAO } from "./versao";

/** O mínimo do electron-updater que usamos, para poder testar sem o Electron. */
export interface Atualizador {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL(opcoes: { provider: "generic"; url: string; useMultipleRangeRequest: boolean }): void;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(): void;
  on(evento: "update-available" | "update-downloaded" | "download-progress" | "error", ouvinte: (info?: { version?: string; percent?: number }) => void): void;
}

export const INTERVALO_VERIFICACAO_MS = 6 * 60 * 60 * 1000;

/**
 * Atualização pelo último GitHub Release (ADR 0028). Com `automatica` (Windows, e macOS com o AtualizadorDoMac) baixa sozinho; sem ela só avisa.
 */
export class GerenteDeAtualizacao {
  private estadoAtual: EstadoAtualizacao = { status: "nenhuma" };
  private temporizador: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly atualizador: Atualizador,
    automatica: boolean,
    private readonly emitir: (estado: EstadoAtualizacao) => void,
    private readonly registrarErro: (mensagem: string) => void = () => undefined,
  ) {
    atualizador.autoDownload = automatica;
    atualizador.autoInstallOnAppQuit = automatica;

    atualizador.on("update-available", (info) => {
      const versao = info?.version ?? "";
      // Uma nova verificação não desfaz o que já está pronto para instalar.
      if (this.estadoAtual.status === "pronta" && this.estadoAtual.versao === versao) return;
      this.definir(automatica ? { status: "baixando", versao, progresso: 0 } : { status: "manual", versao });
    });
    atualizador.on("download-progress", (info) => {
      if (this.estadoAtual.status !== "baixando") return;
      const progresso = Math.min(100, Math.max(0, Math.floor(info?.percent ?? 0)));
      if (progresso !== this.estadoAtual.progresso) this.definir({ ...this.estadoAtual, progresso });
    });
    atualizador.on("update-downloaded", (info) => this.definir({ status: "pronta", versao: info?.version ?? "" }));
    atualizador.on("error", () => {
      // Sem isso o "Baixando..." ficaria preso até a próxima verificação.
      if (this.estadoAtual.status === "baixando") this.definir({ status: "falhou", versao: this.estadoAtual.versao });
      this.registrarErro("Falha ao verificar atualização.");
    });
  }

  estado(): EstadoAtualizacao {
    return this.estadoAtual;
  }

  /** Na abertura: aponta o feed e verifica de tempos em tempos. */
  iniciar(): void {
    this.parar();
    // O GitHub não atende vários trechos num pedido só: o download diferencial pede um de cada vez.
    this.atualizador.setFeedURL({ provider: "generic", url: PUBLICACAO, useMultipleRangeRequest: false });
    void this.verificar();
    this.temporizador = setInterval(() => void this.verificar(), INTERVALO_VERIFICACAO_MS);
  }

  instalar(): void {
    if (this.estadoAtual.status === "pronta") this.atualizador.quitAndInstall();
  }

  parar(): void {
    if (this.temporizador) clearInterval(this.temporizador);
    this.temporizador = null;
  }

  async verificar(): Promise<void> {
    try {
      await this.atualizador.checkForUpdates();
    } catch {
      this.registrarErro("Publicação de atualizações indisponível.");
    }
  }

  private definir(estado: EstadoAtualizacao): void {
    this.estadoAtual = estado;
    this.emitir(estado);
  }
}

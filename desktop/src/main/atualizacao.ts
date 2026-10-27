import type { EstadoAtualizacao } from "@shared/tipos";

/** O mínimo do electron-updater que usamos, para poder testar sem o Electron. */
export interface Atualizador {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL(opcoes: { provider: "generic"; url: string }): void;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(): void;
  on(evento: "update-available" | "update-downloaded" | "error", ouvinte: (info?: { version?: string }) => void): void;
}

export const INTERVALO_VERIFICACAO_MS = 6 * 60 * 60 * 1000;

/**
 * Atualização pelo próprio servidor (<servidor>/updates, na mini PC): o repositório é privado, então os
 * clientes não leem os Releases do GitHub. No Windows baixa e instala sozinho; no macOS sem assinatura
 * só avisa que há versão nova.
 */
export class GerenteDeAtualizacao {
  private estadoAtual: EstadoAtualizacao = { status: "nenhuma" };
  private temporizador: ReturnType<typeof setInterval> | null = null;
  private servidor: string | null = null;

  constructor(
    private readonly atualizador: Atualizador,
    private readonly plataforma: NodeJS.Platform,
    private readonly emitir: (estado: EstadoAtualizacao) => void,
    private readonly registrarErro: (mensagem: string) => void = () => undefined,
  ) {
    const automatica = plataforma === "win32";
    atualizador.autoDownload = automatica;
    atualizador.autoInstallOnAppQuit = automatica;

    atualizador.on("update-available", (info) => {
      const versao = info?.version ?? "";
      this.definir(automatica ? { status: "baixando", versao } : { status: "manual", versao });
    });
    atualizador.on("update-downloaded", (info) => this.definir({ status: "pronta", versao: info?.version ?? "" }));
    atualizador.on("error", () => this.registrarErro("Falha ao verificar atualização."));
  }

  estado(): EstadoAtualizacao {
    return this.estadoAtual;
  }

  /** Chamado quando o servidor muda (ou na abertura): aponta o feed e verifica. */
  iniciar(servidor: string | null): void {
    this.parar();
    this.servidor = servidor;
    if (!servidor) return;

    this.atualizador.setFeedURL({ provider: "generic", url: `${servidor}/updates` });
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

  private async verificar(): Promise<void> {
    if (!this.servidor) return;
    try {
      await this.atualizador.checkForUpdates();
    } catch {
      this.registrarErro("Servidor de atualização indisponível.");
    }
  }

  private definir(estado: EstadoAtualizacao): void {
    this.estadoAtual = estado;
    this.emitir(estado);
  }
}

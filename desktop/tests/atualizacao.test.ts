import { describe, expect, it, vi } from "vitest";
import { GerenteDeAtualizacao, INTERVALO_VERIFICACAO_MS, type Atualizador } from "../src/main/atualizacao";

function falso() {
  const ouvintes: Record<string, (info?: { version?: string; percent?: number }) => void> = {};
  const atualizador: Atualizador = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    setFeedURL: vi.fn(),
    checkForUpdates: vi.fn(async () => undefined),
    quitAndInstall: vi.fn(),
    on: (evento, ouvinte) => {
      ouvintes[evento] = ouvinte;
    },
  };
  return { atualizador, ouvintes };
}

describe("GerenteDeAtualizacao", () => {
  it("aponta o feed para o último Release e verifica na hora e periodicamente", () => {
    vi.useFakeTimers();
    const { atualizador } = falso();
    const g = new GerenteDeAtualizacao(atualizador, true, () => undefined);

    g.iniciar();
    vi.advanceTimersByTime(INTERVALO_VERIFICACAO_MS);

    expect(atualizador.setFeedURL).toHaveBeenCalledWith({ provider: "generic", url: "https://github.com/Clezar-Sistemas/clezar-erp/releases/latest/download", useMultipleRangeRequest: false });
    expect(atualizador.checkForUpdates).toHaveBeenCalledTimes(2);
    g.parar();
    vi.useRealTimers();
  });

  it("no Windows baixa sozinho e permite reiniciar quando pronta", () => {
    const { atualizador, ouvintes } = falso();
    const emitidos: string[] = [];
    const g = new GerenteDeAtualizacao(atualizador, true, (e) => emitidos.push(e.status));

    expect(atualizador.autoDownload).toBe(true);
    ouvintes["update-available"]?.({ version: "1.2.0" });
    ouvintes["update-downloaded"]?.({ version: "1.2.0" });
    g.instalar();

    expect(emitidos).toEqual(["baixando", "pronta"]);
    expect(atualizador.quitAndInstall).toHaveBeenCalled();
  });

  it("sem atualização automática só avisa e nunca tenta instalar", () => {
    const { atualizador, ouvintes } = falso();
    const g = new GerenteDeAtualizacao(atualizador, false, () => undefined);

    expect(atualizador.autoDownload).toBe(false);
    ouvintes["update-available"]?.({ version: "1.2.0" });
    g.instalar();

    expect(g.estado()).toEqual({ status: "manual", versao: "1.2.0" });
    expect(atualizador.quitAndInstall).not.toHaveBeenCalled();
  });

  it("acompanha a porcentagem, só quando ela muda", () => {
    const { atualizador, ouvintes } = falso();
    const emitidos: unknown[] = [];
    new GerenteDeAtualizacao(atualizador, true, (e) => emitidos.push(e.status === "baixando" ? e.progresso : e.status));

    ouvintes["update-available"]?.({ version: "1.2.0" });
    for (const percent of [10.2, 10.9, 55]) ouvintes["download-progress"]?.({ percent });

    expect(emitidos).toEqual([0, 10, 55]);
  });

  it("uma nova verificação não desfaz o que já está pronto", () => {
    const { atualizador, ouvintes } = falso();
    const g = new GerenteDeAtualizacao(atualizador, true, () => undefined);

    ouvintes["update-available"]?.({ version: "1.2.0" });
    ouvintes["update-downloaded"]?.({ version: "1.2.0" });
    ouvintes["update-available"]?.({ version: "1.2.0" });

    expect(g.estado()).toEqual({ status: "pronta", versao: "1.2.0" });
  });

  it("download que falha deixa de estar baixando", () => {
    const { atualizador, ouvintes } = falso();
    const g = new GerenteDeAtualizacao(atualizador, true, () => undefined);

    ouvintes["update-available"]?.({ version: "1.2.0" });
    ouvintes["error"]?.();

    expect(g.estado()).toEqual({ status: "falhou", versao: "1.2.0" });
  });

  it("falha de rede ao verificar não derruba nem muda o estado", async () => {
    const { atualizador } = falso();
    vi.mocked(atualizador.checkForUpdates).mockRejectedValue(new Error("sem rede"));
    const avisos: string[] = [];
    const g = new GerenteDeAtualizacao(atualizador, true, () => undefined, (m) => avisos.push(m));

    g.iniciar();
    await Promise.resolve();
    await Promise.resolve();

    expect(g.estado()).toEqual({ status: "nenhuma" });
    expect(avisos).toHaveLength(1);
    g.parar();
  });
});

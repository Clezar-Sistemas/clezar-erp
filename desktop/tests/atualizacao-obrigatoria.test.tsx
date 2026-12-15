// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INTERVALO_DA_VERSAO_MS, useVersaoExigida } from "@/app/useVersaoExigida";
import { AtualizacaoObrigatoria, ESPERA_ANTES_DE_AVISAR_MS, SemConexao } from "@/features/hub/TelasDeManutencao";
import type { EstadoAtualizacao, SituacaoDaVersao } from "@comum/tipos";

const antiga: SituacaoDaVersao = { exigeAtualizar: true, atual: "0.1.0", minima: "0.2.0", link: "https://erp.test/baixar" };
const versao = vi.fn<() => Promise<SituacaoDaVersao | null>>();
const baixarNovaVersao = vi.fn(async () => undefined);
const instalar = vi.fn(async () => undefined);
const verificar = vi.fn(async () => undefined);

function comAtualizacao(estado: EstadoAtualizacao) {
  (window as unknown as { clezar: unknown }).clezar = {
    servidor: { versao, baixarNovaVersao },
    atualizacao: { estado: async () => estado, aoMudar: () => () => undefined, instalar, verificar },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  versao.mockReset();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  comAtualizacao({ status: "nenhuma" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Sonda({ autenticado = false }: { autenticado?: boolean }) {
  const { respondida, exigida } = useVersaoExigida("https://erp.test", autenticado);
  return <p>{!respondida ? "perguntando" : (exigida?.minima ?? "liberado")}</p>;
}

describe("versão exigida", () => {
  it("insiste até o servidor responder e então bloqueia", async () => {
    vi.useFakeTimers();
    versao.mockResolvedValueOnce(null).mockResolvedValue(antiga);
    render(<Sonda />);
    await act(async () => {});
    expect(screen.getByText("perguntando")).toBeInTheDocument();

    await act(async () => void (await vi.advanceTimersByTimeAsync(INTERVALO_DA_VERSAO_MS)));

    expect(screen.getByText("0.2.0")).toBeInTheDocument();
    expect(versao).toHaveBeenCalledTimes(2);
  });

  it("não pergunta durante o uso e pergunta de novo ao voltar para o login", async () => {
    versao.mockResolvedValueOnce({ ...antiga, exigeAtualizar: false }).mockResolvedValue(antiga);
    const tela = render(<Sonda />);
    await screen.findByText("liberado");

    tela.rerender(<Sonda autenticado />);
    expect(versao).toHaveBeenCalledTimes(1);
    tela.rerender(<Sonda />);

    expect(await screen.findByText("0.2.0")).toBeInTheDocument();
  });
});

describe("tela de atualização obrigatória", () => {
  it("não mostra campos nem versão, verifica na hora e baixa o instalador", async () => {
    render(<AtualizacaoObrigatoria situacao={antiga} />);

    expect(verificar).toHaveBeenCalled();
    expect(screen.queryByLabelText("Usuário")).not.toBeInTheDocument();
    expect(screen.queryByText(/0\.1\.0|0\.2\.0/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Baixar a versão nova" }));
    expect(baixarNovaVersao).toHaveBeenCalledOnce();
  });

  it("sem link, manda pedir o instalador", () => {
    render(<AtualizacaoObrigatoria situacao={{ ...antiga, link: "" }} />);

    expect(screen.getByText("Peça o novo instalador ao administrador.")).toBeInTheDocument();
  });

  it("mostra a porcentagem enquanto baixa", async () => {
    comAtualizacao({ status: "baixando", versao: "0.2.0", progresso: 40 });
    render(<AtualizacaoObrigatoria situacao={antiga} />);

    expect(await screen.findByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
  });

  it("pronta: reinicia e atualiza", async () => {
    comAtualizacao({ status: "pronta", versao: "0.2.0" });
    render(<AtualizacaoObrigatoria situacao={antiga} />);

    await userEvent.click(await screen.findByRole("button", { name: "Reiniciar e atualizar" }));
    expect(instalar).toHaveBeenCalledOnce();
  });

  it("download que falhou: tenta de novo", async () => {
    comAtualizacao({ status: "falhou", versao: "0.2.0" });
    render(<AtualizacaoObrigatoria situacao={antiga} />);

    verificar.mockClear();
    await userEvent.click(await screen.findByRole("button", { name: "Tentar de novo" }));
    expect(verificar).toHaveBeenCalledOnce();
  });
});

describe("sem conexão", () => {
  it("só avisa depois de um tempo, sem mostrar o endereço do servidor", () => {
    vi.useFakeTimers();
    render(<SemConexao />);
    expect(screen.queryByRole("heading", { name: "Sem conexão" })).not.toBeInTheDocument();

    act(() => void vi.advanceTimersByTime(ESPERA_ANTES_DE_AVISAR_MS));

    expect(screen.getByRole("heading", { name: "Sem conexão" })).toBeInTheDocument();
    expect(screen.queryByText(/https?:/)).not.toBeInTheDocument();
  });
});

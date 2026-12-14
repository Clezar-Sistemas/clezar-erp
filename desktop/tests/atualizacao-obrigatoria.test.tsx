// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INTERVALO_DA_VERSAO_MS, useVersaoExigida } from "@/app/useVersaoExigida";
import { AtualizacaoObrigatoria } from "@/features/hub/Telas";
import type { SituacaoDaVersao } from "@comum/tipos";

const antiga: SituacaoDaVersao = { exigeAtualizar: true, atual: "0.1.0", minima: "0.2.0", link: "https://erp.test/baixar" };
const versao = vi.fn<() => Promise<SituacaoDaVersao | null>>();
const baixarNovaVersao = vi.fn(async () => undefined);

beforeEach(() => {
  versao.mockReset();
  (window as unknown as { clezar: unknown }).clezar = { servidor: { versao, baixarNovaVersao } };
});
afterEach(() => vi.useRealTimers());

function Sonda() {
  return <p>{useVersaoExigida("https://erp.test")?.minima ?? "liberado"}</p>;
}

describe("atualização obrigatória", () => {
  it("insiste até o servidor responder e então bloqueia", async () => {
    vi.useFakeTimers();
    versao.mockResolvedValueOnce(null).mockResolvedValue(antiga);
    render(<Sonda />);
    await act(async () => {});
    expect(screen.getByText("liberado")).toBeInTheDocument();

    await act(async () => void (await vi.advanceTimersByTimeAsync(INTERVALO_DA_VERSAO_MS)));

    expect(screen.getByText("0.2.0")).toBeInTheDocument();
    expect(versao).toHaveBeenCalledTimes(2);
  });

  it("mostra as versões e baixa pelo processo principal", async () => {
    render(<AtualizacaoObrigatoria situacao={antiga} aoTrocarServidor={() => undefined} />);

    expect(screen.getByText(/0\.1\.0.*0\.2\.0/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Baixar a versão nova" }));

    expect(baixarNovaVersao).toHaveBeenCalledOnce();
  });

  it("sem link, manda pedir o instalador", () => {
    render(<AtualizacaoObrigatoria situacao={{ ...antiga, link: "" }} aoTrocarServidor={() => undefined} />);

    expect(screen.getByText("Peça o novo instalador ao administrador.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Baixar a versão nova" })).not.toBeInTheDocument();
  });
});

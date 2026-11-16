// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useServidorDisponivel, INTERVALO_DA_CHECAGEM_MS } from "@/app/useServidorDisponivel";

function Sonda({ servidor, ativo = true }: { servidor: string | null; ativo?: boolean }) {
  return <p>{useServidorDisponivel(servidor, ativo) ? "no ar" : "esperando"}</p>;
}

const disponivel = vi.fn<() => Promise<boolean>>();

beforeEach(() => {
  vi.useFakeTimers();
  disponivel.mockReset();
  (window as unknown as { clezar: unknown }).clezar = { servidor: { disponivel } };
});
afterEach(() => vi.useRealTimers());

describe("useServidorDisponivel", () => {
  it("pergunta de novo até o servidor responder e para de perguntar depois", async () => {
    disponivel.mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
    render(<Sonda servidor="http://localhost:8080" />);

    await act(async () => {});
    expect(screen.getByText("esperando")).toBeInTheDocument();
    await act(async () => void (await vi.advanceTimersByTimeAsync(INTERVALO_DA_CHECAGEM_MS)));
    await act(async () => void (await vi.advanceTimersByTimeAsync(INTERVALO_DA_CHECAGEM_MS)));
    expect(screen.getByText("no ar")).toBeInTheDocument();

    await act(async () => void (await vi.advanceTimersByTimeAsync(INTERVALO_DA_CHECAGEM_MS * 5)));
    expect(disponivel).toHaveBeenCalledTimes(3);
  });

  it("não pergunta quando já há sessão (inativo) ou não há servidor", async () => {
    render(<Sonda servidor="http://localhost:8080" ativo={false} />);
    render(<Sonda servidor={null} />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(INTERVALO_DA_CHECAGEM_MS * 2)));
    expect(disponivel).not.toHaveBeenCalled();
  });
});

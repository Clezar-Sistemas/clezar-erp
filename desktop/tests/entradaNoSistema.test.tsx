// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AberturaDoSistema } from "@/app/AberturaDoSistema";
import { deveAbrirComAnimacao } from "@/app/entradaNoSistema";
import type { EstadoSessao } from "@comum/tipos";

const fora: EstadoSessao = { servidor: "http://x", autenticado: false, usuarioNome: "", usuarioLogin: "", deveTrocarSenha: false, administrador: false, empresaAtivaId: null, empresas: [] };
const dentro: EstadoSessao = { ...fora, autenticado: true, empresaAtivaId: "1" };

afterEach(() => {
  vi.useRealTimers();
});

describe("deveAbrirComAnimacao", () => {
  it("abre para quem sai de uma tela de entrada para o sistema", () => {
    expect(deveAbrirComAnimacao(fora, dentro)).toBe(true);
  });

  it.each([
    ["sessão retomada ao abrir o app", null, dentro],
    ["troca de empresa", dentro, { ...dentro, empresaAtivaId: "2" }],
    ["saída", dentro, fora],
    ["login que ainda vai escolher a empresa", fora, { ...dentro, empresaAtivaId: null }],
  ])("não abre: %s", (_caso, anterior, nova) => {
    expect(deveAbrirComAnimacao(anterior, nova)).toBe(false);
  });
});

describe("AberturaDoSistema", () => {
  it("segura a tela, termina depois da pausa no centro e limpa a raiz", () => {
    vi.useFakeTimers();
    const aoTerminar = vi.fn();
    const { unmount } = render(<AberturaDoSistema aoTerminar={aoTerminar} />);

    expect(document.documentElement.dataset["abertura"]).toBe("centro");
    expect(aoTerminar).not.toHaveBeenCalled();

    // Sem o topo na tela (nem animações no jsdom), não há para onde voar: termina direto.
    act(() => vi.advanceTimersByTime(600));
    expect(aoTerminar).toHaveBeenCalledOnce();

    unmount();
    expect(document.documentElement.dataset["abertura"]).toBeUndefined();
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AtalhosProvider } from "@/app/atalhos";
import { MODULOS } from "@/app/modulos";
import { NavegacaoProvider } from "@/app/navegacao";
import { UsuarioDasPreferencias } from "@/app/ordemDasColunas";
import { HubDoModulo } from "@/features/hub/Hub";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";

afterEach(cleanup);

// O jsdom não tem layout: cada opção ganha o lugar que teria na tela (coluna da seção, linha dentro dela).
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (!this.hasAttribute("data-opcao-do-modulo")) return new DOMRect(0, 0, 0, 0);
    const secao = this.closest("section")!;
    const coluna = Array.from(secao.parentElement!.children).indexOf(secao);
    const linha = Array.from(secao.querySelectorAll("button[data-opcao-do-modulo]")).indexOf(this as HTMLButtonElement);
    return new DOMRect(coluna * 300, linha * 60, 200, 40);
  });
});

describe("setas na tela do módulo", () => {
  it("a primeira seta foca uma opção; as setas andam pelas colunas e linhas, e param nas pontas", async () => {
    render(
      <ToastProvider>
        <ConfirmacaoProvider>
          <AtalhosProvider>
            <NavegacaoProvider inicial="vendas">
              <UsuarioDasPreferencias.Provider value="setas">
                <HubDoModulo modulo={MODULOS.find((m) => m.id === "vendas")!} />
              </UsuarioDasPreferencias.Provider>
            </NavegacaoProvider>
          </AtalhosProvider>
        </ConfirmacaoProvider>
      </ToastProvider>,
    );
    const secoes = screen.getAllByRole("region");
    const opcoesDe = (i: number) => within(secoes[i]!).getAllByRole("button");

    await userEvent.keyboard("{ArrowDown}");
    expect(opcoesDe(0)[0]).toHaveFocus(); // sem nada focado, vai para a primeira

    await userEvent.keyboard("{ArrowRight}");
    expect(opcoesDe(1)[0]).toHaveFocus(); // coluna do meio (operações)

    await userEvent.keyboard("{ArrowRight}");
    expect(opcoesDe(2)[0]).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(opcoesDe(2)[0]).toHaveFocus(); // ponta: continua onde estava

    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(opcoesDe(0)[0]).toHaveFocus();

    if (opcoesDe(0).length > 1) {
      await userEvent.keyboard("{ArrowDown}");
      expect(opcoesDe(0)[1]).toHaveFocus();
      await userEvent.keyboard("{ArrowUp}");
      expect(opcoesDe(0)[0]).toHaveFocus();
    }
  });
});

// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Dialogo } from "@/shared/ui/Dialogo";

// O jsdom não implementa <dialog>: o bastante para saber como foi aberto.
beforeAll(() => {
  HTMLDialogElement.prototype.show = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
    this.dataset.modal = "";
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

describe("tela cheia", () => {
  it("abre dentro da área da aba, sem ser modal, cobrindo só o conteúdo dela", () => {
    const aoFechar = vi.fn();
    const arvore = (aberto: boolean) => (
      <>
        <header>
          <button>Menu do usuário</button>
        </header>
        <div data-anfitriao-de-tela="" data-ativa="true">
          <div data-testid="lista">lista</div>
        </div>
        <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Venda" telaCheia>
          conteúdo
        </Dialogo>
      </>
    );
    const { rerender } = render(arvore(false));
    rerender(arvore(true));

    const tela = screen.getByRole("dialog", { name: "Venda" });
    expect(tela.parentElement).toHaveAttribute("data-anfitriao-de-tela");
    expect(tela.dataset.modal).toBeUndefined();
    expect(screen.getByTestId("lista")).toHaveAttribute("inert");
    expect(screen.getByRole("banner")).not.toHaveAttribute("inert");

    fireEvent.keyDown(tela, { key: "Escape" });
    expect(aoFechar).toHaveBeenCalledOnce();

    rerender(arvore(false));
    expect(screen.getByTestId("lista")).not.toHaveAttribute("inert");
  });
});

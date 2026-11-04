// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";
import { secaoEmDestaque } from "@/shared/form/useSecoesDoFormulario";

describe("atalho de seções do formulário", () => {
  it("rola só a área do formulário, nunca com scrollIntoView (que move também o miolo do app)", async () => {
    const intoView = vi.fn();
    Element.prototype.scrollIntoView = intoView;
    const rolagem = vi.fn();
    Element.prototype.scrollTo = rolagem as unknown as typeof Element.prototype.scrollTo;

    render(
      <ToastProvider>
        <ConfirmacaoProvider>
          <AtalhosProvider>
            <NavegacaoProvider inicial="x">
              <div data-testid="area" style={{ overflowY: "auto" }}>
                <FormularioPadrao titulo="Teste" schema={z.object({})} valoresIniciais={{}} aoSalvar={async () => ({ ok: true })}>
                  {() => (
                    <>
                      <SecaoDoFormulario icone={null} titulo="Primeira">
                        <p>a</p>
                      </SecaoDoFormulario>
                      <SecaoDoFormulario icone={null} titulo="Segunda">
                        <p>b</p>
                      </SecaoDoFormulario>
                    </>
                  )}
                </FormularioPadrao>
              </div>
            </NavegacaoProvider>
          </AtalhosProvider>
        </ConfirmacaoProvider>
      </ToastProvider>,
    );

    // A aba do topo (e não o cabeçalho da seção, que tem o mesmo nome).
    const abas = await screen.findByRole("navigation", { name: "Seções do formulário" });
    await userEvent.click(within(abas).getByRole("button", { name: "Segunda" }));

    // A rolagem espera a seção abrir (um quadro depois).
    await waitFor(() => expect(rolagem).toHaveBeenCalledOnce());
    expect(intoView).not.toHaveBeenCalled();
    expect(rolagem.mock.instances[0]).toBe(screen.getByTestId("area"));
  });
});

describe("seção em destaque conforme se rola", () => {
  const topos = (...valores: number[]) => valores.map((topo, i) => ({ id: `s${i}`, topo }));

  it("é a última cujo topo já passou do limite, e a primeira enquanto nenhuma passou", () => {
    expect(secaoEmDestaque(topos(200, 700, 1200), 136, false)).toBe("s0");
    expect(secaoEmDestaque(topos(100, 700, 1200), 136, false)).toBe("s0");
    expect(secaoEmDestaque(topos(-300, 100, 900), 136, false)).toBe("s1");
    expect(secaoEmDestaque(topos(-900, -400, 120), 136, false)).toBe("s2");
  });

  it("no fim da rolagem a última seção fica em destaque, mesmo curta e com a anterior ainda em tela", () => {
    // Endereço (s1) ainda ocupa a tela e Observações (s2) está lá embaixo, sem alcançar o topo.
    expect(secaoEmDestaque(topos(-900, -100, 480), 136, false)).toBe("s1");
    expect(secaoEmDestaque(topos(-900, -100, 480), 136, true)).toBe("s2");
  });
});

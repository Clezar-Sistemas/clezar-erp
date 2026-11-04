// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import { CampoTexto } from "@/shared/form/campos";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { SecaoDoFormulario } from "@/shared/form/SecaoDoFormulario";

const esquema = z.object({ nome: z.string().min(2, "Informe o nome."), obs: z.string().min(2, "Informe a observação.") });

function Tela({ aoSalvar = async () => ({ ok: true as const }) }: { aoSalvar?: () => Promise<{ ok: true }> }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial="x">
            <div style={{ overflowY: "auto" }}>
              <FormularioPadrao titulo="Teste" schema={esquema} valoresIniciais={{ nome: "", obs: "" }} aoSalvar={aoSalvar}>
                {(form) => (
                  <>
                    <SecaoDoFormulario icone={null} titulo="Dados">
                      <CampoTexto controle={form.control} nome="nome" rotulo="Nome" />
                    </SecaoDoFormulario>
                    <SecaoDoFormulario icone={null} titulo="Observações">
                      <CampoTexto controle={form.control} nome="obs" rotulo="Observação" />
                    </SecaoDoFormulario>
                  </>
                )}
              </FormularioPadrao>
            </div>
          </NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

const conteudoVisivel = (rotulo: string) => !screen.getByLabelText(rotulo).closest("[data-recolhida]");

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
});

describe("seções recolhíveis", () => {
  it("de início só a primeira vem aberta; as outras vêm recolhidas", async () => {
    render(<Tela />);

    await screen.findAllByRole("button", { name: "Observações" });
    expect(conteudoVisivel("Nome")).toBe(true);
    expect(conteudoVisivel("Observação")).toBe(false);
    const setas = screen.getAllByRole("button", { expanded: false });
    expect(setas.map((b) => b.textContent)).toEqual(["Observações"]);
  });

  it("a seta abre e recolhe, e o que foi digitado não se perde ao recolher", async () => {
    render(<Tela />);
    await screen.findAllByRole("button", { name: "Observações" });
    const [secaoObs] = screen.getAllByRole("button", { expanded: false });

    await userEvent.click(secaoObs!);
    expect(conteudoVisivel("Observação")).toBe(true);
    await userEvent.type(screen.getByLabelText("Observação"), "algo");

    await userEvent.click(screen.getAllByRole("button", { name: "Observações", expanded: true })[0]!);
    expect(conteudoVisivel("Observação")).toBe(false);
    await userEvent.click(screen.getAllByRole("button", { name: "Observações", expanded: false })[0]!);
    expect(screen.getByLabelText("Observação")).toHaveValue("algo");
  });

  it("a aba do topo, além de ir até a seção, abre a que estava recolhida", async () => {
    render(<Tela />);
    const abas = await screen.findByRole("navigation", { name: "Seções do formulário" });
    expect(conteudoVisivel("Observação")).toBe(false);

    await userEvent.click(within(abas).getByRole("button", { name: "Observações" }));

    expect(conteudoVisivel("Observação")).toBe(true);
    await waitFor(() => expect(Element.prototype.scrollTo).toHaveBeenCalled());
  });

  it("salvar com erro numa seção recolhida a abre, para o erro aparecer", async () => {
    const aoSalvar = vi.fn(async () => ({ ok: true as const }));
    render(<Tela aoSalvar={aoSalvar} />);
    await screen.findAllByRole("button", { name: "Observações" });

    await userEvent.type(screen.getByLabelText("Nome"), "Ana");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(conteudoVisivel("Observação")).toBe(true));
    expect(await screen.findByText("Informe a observação.")).toBeInTheDocument();
    expect(aoSalvar).not.toHaveBeenCalled();
  });
});

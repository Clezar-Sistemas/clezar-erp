// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { FormularioPadrao } from "@/shared/form/FormularioPadrao";
import { CampoTexto } from "@/shared/form/campos";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";

afterEach(cleanup);

const schema = z.object({ nome: z.string().min(1, "Informe o nome."), apelido: z.string() });

function montar(somenteLeitura = false) {
  render(
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <button type="button">Menu de fora</button>
          <NavegacaoProvider inicial="estoque/marcas/novo">
            <FormularioPadrao titulo="Dados" schema={schema} valoresIniciais={{ nome: "", apelido: "" }} aoSalvar={async () => ({ ok: true })} somenteLeitura={somenteLeitura}>
              {(form) => (
                <>
                  <CampoTexto<z.infer<typeof schema>> controle={form.control} nome="nome" rotulo="Nome" />
                  <CampoTexto<z.infer<typeof schema>> controle={form.control} nome="apelido" rotulo="Apelido" />
                </>
              )}
            </FormularioPadrao>
          </NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>,
  );
}

describe("cadastro abre no primeiro campo", () => {
  it("já dá para digitar; sair sem escrever não reclama, mas depois de apagar reclama", async () => {
    montar();
    const nome = screen.getByLabelText(/^Nome/);
    await waitFor(() => expect(nome).toHaveFocus());

    await userEvent.tab();
    expect(screen.queryByText("Informe o nome.")).not.toBeInTheDocument();

    await userEvent.type(nome, "a{backspace}");
    await userEvent.tab();
    expect(await screen.findByText("Informe o nome.")).toBeInTheDocument();
  });

  it("sair do formulário (menu, Cancelar) não avisa nada", async () => {
    montar();
    const apelido = screen.getByLabelText(/^Apelido/);
    const nome = screen.getByLabelText(/^Nome/);
    await waitFor(() => expect(nome).toHaveFocus());

    // Escreveu e apagou: o campo está errado, mas a pessoa foi para fora do formulário.
    await userEvent.type(nome, "a{backspace}");
    await userEvent.click(screen.getByRole("button", { name: "Menu de fora" }));
    await new Promise((resolver) => setTimeout(resolver, 60));
    expect(screen.queryByText("Informe o nome.")).not.toBeInTheDocument();
    expect(apelido).toHaveValue("");

    // Ao tentar salvar, avisa.
    await userEvent.type(apelido, "x");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Informe o nome.")).toBeInTheDocument();
  });

  it("na consulta não põe o foco em campo nenhum", async () => {
    montar(true);
    await new Promise((resolver) => setTimeout(resolver, 60));

    expect(screen.getByLabelText(/^Nome/)).not.toHaveFocus();
  });
});

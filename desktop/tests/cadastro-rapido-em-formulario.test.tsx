// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CadastroRapido } from "@/features/pessoas/clientes/SeletorDeCliente";
import { ToastProvider } from "@/shared/ui/Toasts";

describe("cadastro rápido dentro de uma tela de lançamento (que é um formulário)", () => {
  it("cadastra só com o nome e não envia o formulário de trás", async () => {
    const aoEnviarATela = vi.fn((e: React.FormEvent) => e.preventDefault());
    const criar = vi.fn().mockResolvedValue({ ok: true, cliente: { id: "c1", nome: "aaa", documento: null, telefone: null, cidade: null, uf: null, ativo: true } });
    const aoCriar = vi.fn();
    render(
      <ToastProvider>
        <form onSubmit={aoEnviarATela}>
          <CadastroRapido aberto nomeInicial="aaa" criar={criar} aoFechar={vi.fn()} aoCriar={aoCriar} />
        </form>
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar e escolher" }));

    await waitFor(() => expect(aoCriar).toHaveBeenCalledOnce());
    expect(criar).toHaveBeenCalledOnce();
    expect(aoEnviarATela).not.toHaveBeenCalled();
    // O cadastro mora fora do formulário da tela: um <form> dentro de outro não envia no navegador.
    expect(screen.getByRole("dialog", { hidden: true }).closest("form")).toBeNull();
  });
});

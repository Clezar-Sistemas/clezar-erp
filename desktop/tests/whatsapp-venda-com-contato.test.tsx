// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";

const obterCliente = vi.hoisted(() => vi.fn());
vi.mock("@/features/pessoas/clientes/api", () => ({ obterCliente, criarCliente: vi.fn() }));

const { SeletorDeClienteDaVenda } = await import("@/app/SeletorDeClienteDaVenda");

describe("Operação aberta pelo WhatsApp", () => {
  it("já vem com o cliente do contato escolhido", async () => {
    obterCliente.mockResolvedValue({ cliente: { id: "cli1", nome: "Maria da Silva", ativo: true }, status: 200 });
    const aoEscolher = vi.fn();

    render(
      <ToastProvider>
        <SeletorDeClienteDaVenda clienteInicial="cli1" aoEscolher={aoEscolher} />
      </ToastProvider>,
    );

    expect(await screen.findByText("Maria da Silva")).toBeTruthy();
    await waitFor(() => expect(aoEscolher).toHaveBeenCalledWith("cli1"));
  });
});

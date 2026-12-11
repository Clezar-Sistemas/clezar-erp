// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({ obterParametrosDeEncomendas: vi.fn(), salvarParametrosDeEncomendas: vi.fn() }));
vi.mock("@/features/encomendas/configuracao/api", () => api);
const { ConfiguracaoDeEncomendas } = await import("@/features/encomendas/configuracao/ConfiguracaoDeEncomendas");

const config = { diasDeAlertaDeEncomenda: 3, mensagemDeEncomendaParcial: "Parcial", mensagemDeEncomendaConcluida: "Pronta {referencia}" };
const CAMPO = "Dias antes da entrega para marcar como perto do prazo";

function montar() {
  render(
    <ToastProvider>
      <ConfiguracaoDeEncomendas />
    </ToastProvider>,
  );
}

describe("parâmetros de encomendas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.obterParametrosDeEncomendas.mockResolvedValue(config);
  });

  it("salva o prazo e volta a mensagem vazia ao padrão", async () => {
    api.salvarParametrosDeEncomendas.mockResolvedValue({ ok: true, registro: { ...config, diasDeAlertaDeEncomenda: 5 } });
    montar();

    await userEvent.clear(await screen.findByLabelText(CAMPO));
    await userEvent.type(screen.getByLabelText(CAMPO), "5");
    await userEvent.clear(screen.getByLabelText("Mensagem de WhatsApp: encomenda parcialmente pronta"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.salvarParametrosDeEncomendas).toHaveBeenCalledWith({ diasDeAlertaDeEncomenda: 5, mensagemDeEncomendaParcial: null, mensagemDeEncomendaConcluida: "Pronta {referencia}" }));
    expect(await screen.findByText("Configuração salva.")).toBeInTheDocument();
  });

  it("não salva com o alerta fora da faixa", async () => {
    montar();
    await userEvent.clear(await screen.findByLabelText(CAMPO));

    const salvar = screen.getByRole("button", { name: "Salvar" });
    expect(salvar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(salvar);
    expect(api.salvarParametrosDeEncomendas).not.toHaveBeenCalled();
  });
});

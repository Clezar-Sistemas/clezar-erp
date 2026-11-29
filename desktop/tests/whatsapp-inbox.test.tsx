// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventoDeWhatsapp } from "@comum/tipos";
import type { Conversa } from "@/features/whatsapp/inbox/api";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({
  listarConversas: vi.fn(),
  listarBaloes: vi.fn(),
  responder: vi.fn(),
  marcarLida: vi.fn(),
  vincularCliente: vi.fn(),
}));

vi.mock("@/features/whatsapp/inbox/api", () => api);

const { CaixaDeEntrada } = await import("@/features/whatsapp/inbox/CaixaDeEntrada");
const { BotaoDoWhatsapp } = await import("@/app/BotaoDoWhatsapp");

const maria: Conversa = {
  id: "c1",
  numeroId: "n1",
  numeroApelido: "Vendas",
  telefone: "5511999998888",
  nome: "Maria",
  clienteId: null,
  clienteNome: null,
  revendedorId: null,
  revendedorNome: null,
  previa: "Tem tamanho G?",
  ultimaMensagemEm: "2026-11-24T12:00:00Z",
  naoLidas: 2,
  fotoDoPerfilUrl: null,
};

const ouvintes = new Set<(evento: EventoDeWhatsapp) => void>();
const emitir = (evento: EventoDeWhatsapp) => act(() => ouvintes.forEach((o) => o(evento)));

function abrir(visivel = true) {
  return render(
    <ToastProvider>
      <CaixaDeEntrada visivel={visivel} aoConfigurarNumeros={vi.fn()} painelDoContato={(c) => <p>Painel de {c.nome}</p>} />
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  ouvintes.clear();
  api.listarConversas.mockResolvedValue([maria]);
  api.listarBaloes.mockResolvedValue([{ id: "m1", direcao: "Recebida", tipo: "Texto", texto: "Oi, tudo bem?", fotoUrl: null, em: "2026-11-24T12:00:00Z", status: "Recebida", erro: null }]);
  api.responder.mockResolvedValue(null);
  (window as unknown as { clezar: unknown }).clezar = {
    whatsapp: {
      aoReceberEvento: (ouvinte: (e: EventoDeWhatsapp) => void) => {
        ouvintes.add(ouvinte);
        return () => ouvintes.delete(ouvinte);
      },
    },
  };
});

describe("Caixa de entrada do WhatsApp", () => {
  it("abre a conversa, marca como lida e responde com Enter", async () => {
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: /Maria/ }));

    expect(await screen.findByText("Oi, tudo bem?")).toBeTruthy();
    expect(screen.getByText("Painel de Maria")).toBeTruthy();
    expect(api.marcarLida).toHaveBeenCalledWith("c1");

    const campo = screen.getByRole("textbox", { name: "Mensagem" });
    await userEvent.type(campo, "Temos sim{Enter}");

    await waitFor(() => expect(api.responder).toHaveBeenCalledWith("c1", "Temos sim", null));
    await waitFor(() => expect((campo as HTMLTextAreaElement).value).toBe(""));
  });

  it("não marca como lida com a aba escondida", async () => {
    abrir(false);
    await userEvent.click(await screen.findByRole("button", { name: /Maria/ }));

    expect(api.marcarLida).not.toHaveBeenCalled();
  });

  it("quando o envio é recusado, avisa e mantém o que foi escrito", async () => {
    api.responder.mockResolvedValue("O número não existe.");
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: /Maria/ }));
    const campo = await screen.findByRole("textbox", { name: "Mensagem" });
    await userEvent.type(campo, "Oi{Enter}");

    expect(await screen.findByText("O número não existe.")).toBeTruthy();
    expect((campo as HTMLTextAreaElement).value).toBe("Oi");
  });

  it("relê a conversa aberta quando chega aviso dela", async () => {
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: /Maria/ }));
    await screen.findByText("Oi, tudo bem?");
    const antes = api.listarBaloes.mock.calls.length;

    await emitir({ tipo: "conversa", numeroId: "n1", dados: '{"conversaId":"c1"}' });

    await waitFor(() => expect(api.listarBaloes.mock.calls.length).toBeGreaterThan(antes));
  });

  it("o botão do topo mostra o total de não lidas", async () => {
    render(<BotaoDoWhatsapp aoAbrir={vi.fn()} />);

    expect(await screen.findByRole("button", { name: "WhatsApp (2 não lidas)" })).toBeTruthy();
  });
});

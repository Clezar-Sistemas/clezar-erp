// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventoDeWhatsapp } from "@comum/tipos";
import type { NumeroDeWhatsapp } from "@/features/whatsapp/api";
import { QrCode } from "@/features/whatsapp/QrCode";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({
  listarNumeros: vi.fn(),
  criarNumero: vi.fn(),
  conectarNumero: vi.fn(),
  desconectarNumero: vi.fn(),
  removerNumero: vi.fn(),
  listarMensagens: vi.fn(),
}));

vi.mock("@/features/whatsapp/api", () => api);

const { NumerosDeWhatsapp } = await import("@/features/whatsapp/NumerosDeWhatsapp");

function numero(apelido: string, status = "Desconectado", extra: Partial<NumeroDeWhatsapp> = {}): NumeroDeWhatsapp {
  return { id: `id-${apelido}`, apelido, telefone: null, status, limiteDiario: 200, ...extra };
}

// A tela ouve em dois lugares (os números e as mensagens): o evento chega aos dois, como na ponte de verdade.
const ouvintes = new Set<(evento: EventoDeWhatsapp) => void>();
const emitir = (evento: EventoDeWhatsapp) => act(() => ouvintes.forEach((o) => o(evento)));
const parouDeOuvir = vi.fn();

function abrir() {
  return render(
    <ToastProvider>
      <ConfirmacaoProvider>
        <NumerosDeWhatsapp />
      </ConfirmacaoProvider>
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  parouDeOuvir.mockReset();
  ouvintes.clear();
  api.listarMensagens.mockResolvedValue([]);
  (window as unknown as { clezar: unknown }).clezar = {
    whatsapp: {
      aoReceberEvento: (ouvinte: (e: EventoDeWhatsapp) => void) => {
        ouvintes.add(ouvinte);
        return () => {
          ouvintes.delete(ouvinte);
          parouDeOuvir();
        };
      },
    },
  };
});

describe("QrCode", () => {
  it("desenha o código como imagem, preto sobre branco, e muda quando o texto muda", () => {
    const { container, rerender } = render(<QrCode texto="2@primeiro" rotulo="Código do número Vendas" />);
    const primeiro = container.querySelector("path")?.getAttribute("d");

    expect(screen.getByRole("img", { name: "Código do número Vendas" })).toBeInTheDocument();
    expect(container.querySelector<SVGRectElement>("rect")?.style.fill).toBe("var(--qr-fundo)");
    expect(container.querySelector<SVGPathElement>("path")?.style.fill).toBe("var(--qr-tinta)");
    expect(primeiro).toBeTruthy();

    rerender(<QrCode texto="2@segundo-diferente" rotulo="Código do número Vendas" />);
    expect(container.querySelector("path")?.getAttribute("d")).not.toBe(primeiro);
  });
});

describe("Números de WhatsApp", () => {
  it("avisa do risco de banimento e mostra cada número com a sua situação", async () => {
    api.listarNumeros.mockResolvedValue([numero("Cobrança"), numero("Vendas", "Conectado", { telefone: "5541999998888" })]);

    abrir();

    const vendas = await screen.findByRole("listitem", { name: "Número Vendas" });
    expect(screen.getByText(/número secundário/i)).toBeInTheDocument();
    expect(within(vendas).getByText("Conectado")).toBeInTheDocument();
    expect(within(vendas).getByText(/\+55 \(41\) 99999-8888/)).toBeInTheDocument();
    expect(within(screen.getByRole("listitem", { name: "Número Cobrança" })).getByText("Desconectado")).toBeInTheDocument();
  });

  it("sem números, convida a adicionar o primeiro", async () => {
    api.listarNumeros.mockResolvedValue([]);

    abrir();

    expect(await screen.findByText("Nenhum número ainda")).toBeInTheDocument();
  });

  it("falha ao carregar oferece tentar de novo", async () => {
    api.listarNumeros.mockResolvedValueOnce(null).mockResolvedValueOnce([numero("Vendas")]);
    const usuario = userEvent.setup();

    abrir();
    await usuario.click(await screen.findByRole("button", { name: "Tentar de novo" }));

    expect(await screen.findByRole("listitem", { name: "Número Vendas" })).toBeInTheDocument();
  });

  it("conectar mostra 'gerando o código' e, quando o QR chega pelo evento, o desenha", async () => {
    const vendas = numero("Vendas");
    api.listarNumeros.mockResolvedValue([vendas]);
    api.conectarNumero.mockResolvedValue({ ok: true, valor: { ...vendas, status: "AguardandoQr" } });
    const usuario = userEvent.setup();
    abrir();

    await usuario.click(await screen.findByRole("button", { name: "Conectar" }));

    expect(api.conectarNumero).toHaveBeenCalledWith("id-Vendas");
    expect(await screen.findByText(/Gerando o código/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    emitir({ tipo: "qr", numeroId: "id-Vendas", dados: "2@QR-DE-TESTE" });

    expect(await screen.findByRole("img", { name: /Código para conectar o número Vendas/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
  });

  it("quando o número conecta, o QR some, o status muda e o telefone vem do servidor", async () => {
    const vendas = numero("Vendas", "AguardandoQr");
    api.listarNumeros.mockResolvedValueOnce([vendas]).mockResolvedValue([{ ...vendas, status: "Conectado", telefone: "5541999998888" }]);
    abrir();
    await screen.findByRole("listitem", { name: "Número Vendas" });
    emitir({ tipo: "qr", numeroId: "id-Vendas", dados: "2@QR" });
    expect(await screen.findByRole("img")).toBeInTheDocument();

    emitir({ tipo: "status", numeroId: "id-Vendas", dados: "Conectado" });

    await waitFor(() => expect(screen.queryByRole("img")).not.toBeInTheDocument());
    expect(await screen.findByText(/\+55 \(41\) 99999-8888/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desconectar" })).toBeInTheDocument();
  });

  it("ao abrir com um número já aguardando a leitura (o QR veio antes), pede o QR de novo, uma vez só", async () => {
    api.listarNumeros.mockResolvedValue([numero("Vendas", "AguardandoQr")]);
    api.conectarNumero.mockResolvedValue({ ok: true, valor: numero("Vendas", "AguardandoQr") });

    abrir();
    await screen.findByRole("listitem", { name: "Número Vendas" });

    await waitFor(() => expect(api.conectarNumero).toHaveBeenCalledWith("id-Vendas"));
    emitir({ tipo: "qr", numeroId: "id-Vendas", dados: "2@QR" });
    expect(await screen.findByRole("img")).toBeInTheDocument();
    expect(api.conectarNumero).toHaveBeenCalledTimes(1);
  });

  it("não pede o QR de novo para número desconectado nem para o que já tem QR na tela", async () => {
    api.listarNumeros.mockResolvedValue([numero("Reserva", "Desconectado"), numero("Vendas", "Conectado")]);

    abrir();
    await screen.findByRole("listitem", { name: "Número Reserva" });

    expect(api.conectarNumero).not.toHaveBeenCalled();
  });

  it("número criado por outra pessoa aparece quando o evento chega", async () => {
    api.listarNumeros.mockResolvedValueOnce([]).mockResolvedValue([numero("Novo", "AguardandoQr")]);
    abrir();
    await screen.findByText("Nenhum número ainda");

    emitir({ tipo: "status", numeroId: "id-Novo", dados: "AguardandoQr" });

    expect(await screen.findByRole("listitem", { name: "Número Novo" })).toBeInTheDocument();
  });

  it("erro ao conectar vira aviso (toast) e o número continua desconectado", async () => {
    api.listarNumeros.mockResolvedValue([numero("Vendas")]);
    api.conectarNumero.mockResolvedValue({ ok: false, erro: "O serviço de WhatsApp não está configurado neste servidor." });
    const usuario = userEvent.setup();
    abrir();

    await usuario.click(await screen.findByRole("button", { name: "Conectar" }));

    expect(await screen.findByText("O serviço de WhatsApp não está configurado neste servidor.")).toBeInTheDocument();
    expect(within(screen.getByRole("listitem", { name: "Número Vendas" })).getByText("Desconectado")).toBeInTheDocument();
  });

  it("desconectar um número conectado pede confirmação; cancelar não faz nada", async () => {
    const vendas = numero("Vendas", "Conectado");
    api.listarNumeros.mockResolvedValue([vendas]);
    api.desconectarNumero.mockResolvedValue({ ok: true, valor: { ...vendas, status: "Desconectado" } });
    const usuario = userEvent.setup();
    abrir();

    await usuario.click(await screen.findByRole("button", { name: "Desconectar" }));
    await usuario.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(api.desconectarNumero).not.toHaveBeenCalled();

    await usuario.click(screen.getByRole("button", { name: "Desconectar" }));
    await usuario.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desconectar" }));

    await waitFor(() => expect(api.desconectarNumero).toHaveBeenCalledWith("id-Vendas"));
    expect(await screen.findByText("Desconectado")).toBeInTheDocument();
  });

  it("cancelar a leitura do código desconecta direto, sem confirmação", async () => {
    const vendas = numero("Vendas", "AguardandoQr");
    api.listarNumeros.mockResolvedValue([vendas]);
    api.desconectarNumero.mockResolvedValue({ ok: true, valor: { ...vendas, status: "Desconectado" } });
    const usuario = userEvent.setup();
    abrir();

    await usuario.click(await screen.findByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(api.desconectarNumero).toHaveBeenCalledWith("id-Vendas"));
  });

  it("remover pede confirmação e tira o número da lista", async () => {
    api.listarNumeros.mockResolvedValue([numero("Vendas")]);
    api.removerNumero.mockResolvedValue({ ok: true, valor: null });
    const usuario = userEvent.setup();
    abrir();

    await usuario.click(await screen.findByRole("button", { name: "Remover" }));
    await usuario.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remover" }));

    await waitFor(() => expect(screen.queryByRole("listitem", { name: "Número Vendas" })).not.toBeInTheDocument());
    expect(api.removerNumero).toHaveBeenCalledWith("id-Vendas");
  });

  it("adiciona um número com o nome e o limite, e limpa o formulário", async () => {
    api.listarNumeros.mockResolvedValue([]);
    api.criarNumero.mockResolvedValue({ ok: true, valor: numero("Vendas", "Desconectado", { limiteDiario: 150 }) });
    const usuario = userEvent.setup();
    abrir();
    await screen.findByText("Nenhum número ainda");

    await usuario.type(screen.getByLabelText("Nome do número"), "  Vendas ");
    const limite = screen.getByLabelText("Mensagens por dia");
    await usuario.clear(limite);
    await usuario.type(limite, "150");
    await usuario.click(screen.getByRole("button", { name: "Adicionar número" }));

    await waitFor(() => expect(api.criarNumero).toHaveBeenCalledWith({ apelido: "Vendas", limiteDiario: 150 }));
    expect(await screen.findByRole("listitem", { name: "Número Vendas" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nome do número")).toHaveValue("");
  });

  it("não deixa adicionar sem nome nem com limite fora de 1 a 1000", async () => {
    api.listarNumeros.mockResolvedValue([]);
    const usuario = userEvent.setup();
    abrir();
    await screen.findByText("Nenhum número ainda");
    // O botão é outro elemento quando está desabilitado com motivo: relê a cada checagem.
    const adicionar = () => screen.getByRole("button", { name: "Adicionar número" });

    expect(adicionar()).toHaveAttribute("aria-disabled", "true");
    await usuario.type(screen.getByLabelText("Nome do número"), "Vendas");
    expect(adicionar()).not.toHaveAttribute("aria-disabled", "true");

    const limite = screen.getByLabelText("Mensagens por dia");
    await usuario.clear(limite);
    await usuario.type(limite, "5000");
    expect(adicionar()).toHaveAttribute("aria-disabled", "true");
    expect(api.criarNumero).not.toHaveBeenCalled();
  });

  it("para de ouvir os eventos ao sair da tela", async () => {
    api.listarNumeros.mockResolvedValue([]);
    const { unmount } = abrir();
    await screen.findByText("Nenhum número ainda");

    unmount();

    expect(parouDeOuvir).toHaveBeenCalledTimes(2); // os números e as mensagens
    expect(ouvintes.size).toBe(0);
  });

  describe("últimas mensagens", () => {
    const mensagem = (id: string, extra: Record<string, unknown> = {}) => ({
      id, numeroId: "id-Vendas", destino: "5541999998888", texto: "Sua encomenda está pronta", quantidadeDeFotos: 0, status: "Pendente",
      tentativas: 0, enviarApos: "2026-11-24T10:00:00Z", enviadaEm: null, erro: null, ...extra,
    });

    it("lista o que saiu e o que não saiu, com o motivo da falha e o número usado", async () => {
      api.listarNumeros.mockResolvedValue([numero("Vendas", "Conectado")]);
      api.listarMensagens.mockResolvedValue([
        mensagem("m1", { status: "Enviada", quantidadeDeFotos: 2 }),
        mensagem("m2", { status: "Falhou", erro: "Esse número não tem WhatsApp." }),
      ]);

      abrir();

      const lista = await screen.findByRole("list", { name: "Últimas mensagens" });
      expect(within(lista).getByText("Enviada")).toBeInTheDocument();
      expect(within(lista).getByText(/2 fotos/)).toBeInTheDocument();
      expect(within(lista).getByText("Não enviada")).toBeInTheDocument();
      expect(within(lista).getByText("Esse número não tem WhatsApp.")).toBeInTheDocument();
      expect(within(lista).getAllByText("Pelo número Vendas")).toHaveLength(2);
    });

    it("atualiza ao vivo quando o worker conta como a mensagem terminou", async () => {
      api.listarNumeros.mockResolvedValue([numero("Vendas", "Conectado")]);
      api.listarMensagens.mockResolvedValue([mensagem("m1", { status: "Enviando" })]);
      abrir();
      const lista = await screen.findByRole("list", { name: "Últimas mensagens" });
      expect(within(lista).getByText("Enviando")).toBeInTheDocument();

      emitir({ tipo: "mensagem", numeroId: "id-Vendas", dados: JSON.stringify({ id: "m1", status: "Falhou", destino: "5541999998888", erro: "A foto 2 falhou." }) });

      expect(await within(lista).findByText("A foto 2 falhou.")).toBeInTheDocument();
      expect(within(lista).getByText("Não enviada")).toBeInTheDocument();
    });

    it("sem mensagens, diz que ainda não há nenhuma", async () => {
      api.listarNumeros.mockResolvedValue([numero("Vendas")]);

      abrir();

      expect(await screen.findByText("Nenhuma mensagem enviada ainda.")).toBeInTheDocument();
    });
  });
});

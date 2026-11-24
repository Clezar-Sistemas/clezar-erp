// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventoDeWhatsapp } from "@comum/tipos";
import { AvisosDeWhatsapp } from "@/app/AvisosDeWhatsapp";
import { resultadoDeMensagem } from "@/features/whatsapp/eventos";
import { ToastProvider } from "@/shared/ui/Toasts";

let emitir: (evento: EventoDeWhatsapp) => void;
const parar = vi.fn();

beforeEach(() => {
  parar.mockReset();
  (window as unknown as { clezar: unknown }).clezar = {
    whatsapp: {
      aoReceberEvento: (ouvinte: (e: EventoDeWhatsapp) => void) => {
        emitir = (e) => act(() => ouvinte(e));
        return parar;
      },
    },
  };
});

const mensagem = (status: string, erro: string | null = null): EventoDeWhatsapp => ({
  tipo: "mensagem",
  numeroId: "n1",
  dados: JSON.stringify({ id: "m1", status, destino: "5541999998888", erro }),
});

describe("AvisosDeWhatsapp", () => {
  it("avisa em qualquer tela quando uma mensagem não saiu, com o motivo", () => {
    render(
      <ToastProvider>
        <AvisosDeWhatsapp />
      </ToastProvider>,
    );

    emitir(mensagem("Falhou", "Esse número não tem WhatsApp."));

    expect(screen.getByText("A mensagem para +55 (41) 99999-8888 não foi enviada: Esse número não tem WhatsApp.")).toBeInTheDocument();
  });

  it("não incomoda com o que deu certo, nem com eventos de outro tipo", () => {
    render(
      <ToastProvider>
        <AvisosDeWhatsapp />
      </ToastProvider>,
    );

    emitir(mensagem("Enviada"));
    emitir(mensagem("Pendente"));
    emitir({ tipo: "status", numeroId: "n1", dados: "Conectado" });
    emitir({ tipo: "qr", numeroId: "n1", dados: "2@QR" });

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText(/não foi enviada/)).not.toBeInTheDocument();
  });

  it("para de ouvir ao sair", () => {
    const { unmount } = render(
      <ToastProvider>
        <AvisosDeWhatsapp />
      </ToastProvider>,
    );
    unmount();
    expect(parar).toHaveBeenCalledTimes(1);
  });
});

describe("resultadoDeMensagem", () => {
  it("lê o resultado e ignora o que não tem a forma esperada", () => {
    expect(resultadoDeMensagem(mensagem("Falhou", "x"))).toEqual({ id: "m1", status: "Falhou", destino: "5541999998888", erro: "x" });
    expect(resultadoDeMensagem({ tipo: "mensagem", numeroId: "n1", dados: "{quebrado" })).toBeNull();
    expect(resultadoDeMensagem({ tipo: "mensagem", numeroId: "n1", dados: JSON.stringify({ id: "m1" }) })).toBeNull();
    expect(resultadoDeMensagem({ tipo: "mensagem", numeroId: "n1", dados: null })).toBeNull();
    expect(resultadoDeMensagem({ tipo: "status", numeroId: "n1", dados: "x" })).toBeNull();
  });
});

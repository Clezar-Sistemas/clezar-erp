// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Conversa } from "@/features/whatsapp/inbox/api";
import { pessoaDaRota, tipoDaRota, tituloDaRota } from "@/app/modulos";
import { ToastProvider } from "@/shared/ui/Toasts";

const abrir = vi.hoisted(() => vi.fn());
vi.mock("@/app/navegacao", () => ({ useNavegacao: () => ({ abrir }) }));
vi.mock("@/features/pessoas/ResumoDeVendas", () => ({ ResumoDeVendas: () => null }));
vi.mock("@/features/pessoas/PosicaoFinanceira", () => ({ PosicaoFinanceira: () => null }));

const { PainelDoContato } = await import("@/app/contatoDoWhatsapp/PainelDoContato");

const base: Conversa = {
  id: "c1",
  numeroId: "n1",
  numeroApelido: "Vendas",
  telefone: "5511999998888",
  nome: "Maria",
  clienteId: null,
  clienteNome: null,
  revendedorId: null,
  revendedorNome: null,
  previa: "Oi",
  ultimaMensagemEm: "2026-11-24T12:00:00Z",
  naoLidas: 0,
  fotoDoPerfilUrl: null,
};

const abrirPainel = (conversa: Conversa) =>
  render(
    <ToastProvider>
      <PainelDoContato conversa={conversa} aoMudar={vi.fn()} />
    </ToastProvider>,
  );

beforeEach(() => abrir.mockReset());

describe("Painel do contato no WhatsApp", () => {
  it("sem cadastro, oferece cadastrar com o nome e o telefone da conversa", async () => {
    abrirPainel(base);

    expect(screen.queryByRole("tab", { name: "Vendas" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Nova venda" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar revendedor" }));

    // A gaveta de cliente existe fechada; a de revendedor abre preenchida.
    const campos = screen.getAllByDisplayValue("(11) 99999-8888");
    expect(campos.length).toBeGreaterThan(0);
    expect(screen.getAllByDisplayValue("Maria").length).toBeGreaterThan(0);
  });

  it("sem nome vindo do WhatsApp, o cadastro de revendedor sugere o nome do cliente", async () => {
    abrirPainel({ ...base, nome: null, clienteId: "cli1", clienteNome: "Luana" });

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar revendedor" }));

    expect(screen.getAllByDisplayValue("Luana").length).toBeGreaterThan(0);
  });

  it("mostra a foto de perfil e volta às iniciais se ela não carregar", () => {
    const { container } = abrirPainel({ ...base, fotoDoPerfilUrl: "https://imagens.test/maria.jpg" });
    const foto = container.querySelector('img[src="https://imagens.test/maria.jpg"]')!;
    expect(foto).toBeTruthy();

    fireEvent.error(foto);

    expect(container.querySelector("img")).toBeNull();
  });

  it("de um cliente, mostra vendas e encomendas e abre a nova venda com ele escolhido", async () => {
    abrirPainel({ ...base, clienteId: "cli1", clienteNome: "Maria da Silva" });

    expect(screen.getByRole("tab", { name: "Encomendas" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Fichas" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Nova venda" }));

    expect(abrir).toHaveBeenCalledWith("vendas/vendas/nova/cli1");
  });

  it("de um revendedor, mostra fichas e abre a nova ficha com ele escolhido", async () => {
    abrirPainel({ ...base, revendedorId: "rev1", revendedorNome: "Rita" });

    expect(screen.getByRole("tab", { name: "Fichas" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Encomendas" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Nova ficha" }));

    expect(abrir).toHaveBeenCalledWith("fichas/fichas/nova/rev1");
  });

  it("a operação com o contato escolhido é a mesma tela, e a mesma aba, da sem ele", () => {
    expect(tipoDaRota("vendas/vendas/nova/cli1")).toBe(tipoDaRota("vendas/vendas/nova"));
    expect(tituloDaRota("fichas/fichas/nova/rev1")).toBe("Nova ficha");
    expect(pessoaDaRota("encomendas/encomendas/nova/cli1", "encomendas/encomendas/nova")).toBe("cli1");
    expect(pessoaDaRota("encomendas/encomendas/nova", "encomendas/encomendas/nova")).toBeUndefined();
  });
});

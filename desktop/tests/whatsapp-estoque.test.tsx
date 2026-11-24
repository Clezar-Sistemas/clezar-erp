// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { SaldoResumo } from "@/features/estoque/movimentacao/api";

const api = vi.hoisted(() => ({ movimentarEstoque: vi.fn(), carregarSaldos: vi.fn(), carregarMovimentacoes: vi.fn() }));
vi.mock("@/features/estoque/movimentacao/api", () => api);
vi.mock("@/features/estoque/produtos/api", () => ({ obterProduto: vi.fn() }));
vi.mock("@/features/estoque/categorias/api", () => ({
  obterArvoreDeCategorias: vi.fn(async () => [
    { id: "k1", nome: "Feminino", caminho: "Feminino", nivel: 0, parentId: null, ativo: true, encontrada: true },
    { id: "k2", nome: "Adulto", caminho: "Feminino › Adulto", nivel: 1, parentId: "k1", ativo: true, encontrada: true },
    { id: "k3", nome: "Antiga", caminho: "Antiga", nivel: 0, parentId: null, ativo: false, encontrada: true },
  ]),
}));
vi.mock("@/features/estoque/grades/api", () => ({ carregarGrades: vi.fn(async () => ({ itens: [], total: 0 })) }));

const CLIENTES = vi.hoisted(() => ({ itens: [] as unknown[] }));
vi.mock("@/shared/lib/api", () => ({
  clienteApi: () => ({ GET: vi.fn(async () => ({ data: { itens: CLIENTES.itens, total: CLIENTES.itens.length }, response: { status: 200 } })) }),
}));

const { SaldosLista } = await import("@/features/estoque/movimentacao/SaldosLista");

function Provedores({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial="estoque/saldos">{children}</NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

const SALDOS: SaldoResumo[] = [
  {
    produtoId: "p1",
    referencia: "A-1",
    produto: "Pijama longo",
    marca: "Marca",
    grade: "Adulto",
    categoria: "Feminino › Adulto",
    imagemUrl: "https://fotos.exemplo/a1.jpg",
    total: 5,
    ativo: true,
    tamanhos: [
      { skuId: "s1", tamanho: "P", quantidade: 1 },
      { skuId: "s2", tamanho: "M", quantidade: 4 },
      { skuId: "s3", tamanho: "G", quantidade: 0 },
    ],
  },
  { produtoId: "p2", referencia: "B-2", produto: "Pijama curto", marca: "Marca", grade: "Adulto", categoria: null, imagemUrl: null, total: 0, ativo: true, tamanhos: [{ skuId: "s4", tamanho: "U", quantidade: 0 }] },
];

const enviar = vi.fn();

async function abrirTela() {
  api.carregarSaldos.mockResolvedValue({ itens: SALDOS, total: 2 });
  render(
    <Provedores>
      <SaldosLista />
    </Provedores>,
  );
  await screen.findByText("A-1");
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  enviar.mockReset().mockResolvedValue({ ok: true, fotos: 1, semFoto: [] });
  CLIENTES.itens = [{ id: "c1", nome: "Maria da Silva", documento: null, telefone: "11987654321", cidade: "São Paulo", uf: "SP", ativo: true }];
  (window as unknown as { clezar?: unknown }).clezar = { whatsapp: { enviar } };
});

describe("marcar produtos no saldo", () => {
  it("a primeira coluna tem a caixa de marcar, e a barra de cima mostra quantas estão marcadas", async () => {
    await abrirTela();
    expect(screen.queryByRole("button", { name: "Enviar no WhatsApp" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Marcar A-1" }));
    expect(screen.getByText("1 marcada")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: "Marcar B-2" }));
    expect(screen.getByText("2 marcadas")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Marcar todas desta página" })).toBeChecked();

    await userEvent.click(screen.getByRole("button", { name: "Limpar marcação" }));
    expect(screen.queryByText("2 marcadas")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Marcar A-1" })).not.toBeChecked();
  });

  it("a caixa do cabeçalho marca e desmarca a página toda", async () => {
    await abrirTela();
    const todas = screen.getByRole("checkbox", { name: "Marcar todas desta página" });
    await userEvent.click(todas);
    expect(screen.getByText("2 marcadas")).toBeInTheDocument();
    await userEvent.click(todas);
    expect(screen.queryByText("2 marcadas")).not.toBeInTheDocument();
  });
});

describe("enviar no WhatsApp", () => {
  async function marcarEAbrir() {
    await abrirTela();
    await userEvent.click(screen.getByRole("checkbox", { name: "Marcar todas desta página" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar no WhatsApp" }));
    return screen.findByRole("dialog", { name: "Enviar no WhatsApp" });
  }

  async function escolherMaria(dialogo: HTMLElement) {
    await userEvent.type(within(dialogo).getByRole("combobox"), "Maria");
    await userEvent.click(await within(dialogo).findByRole("option", { name: /Maria da Silva/ }));
  }

  it("escolhe o cliente e manda o telefone, a mensagem e só as fotos que existem", async () => {
    const dialogo = await marcarEAbrir();
    expect(within(dialogo).getByText("1 foto")).toBeInTheDocument();
    expect(within(dialogo).getByRole("button", { name: "Abrir no WhatsApp" })).toHaveAttribute("aria-disabled", "true");

    await escolherMaria(dialogo);
    const mensagem = within(dialogo).getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement;
    expect(mensagem.value).toContain("Olá, Maria!");
    expect(mensagem.value).toContain("• A-1 · Pijama longo · tamanhos: P, M");
    expect(mensagem.value).toContain("• B-2 · Pijama curto · sem estoque");

    const texto = mensagem.value;
    await userEvent.click(within(dialogo).getByRole("button", { name: "Abrir no WhatsApp" }));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    expect(enviar.mock.calls[0]![0]).toEqual({
      telefone: "11987654321",
      texto,
      fotos: [{ url: "https://fotos.exemplo/a1.jpg", nome: "A-1 Pijama longo" }],
    });
    // Enviou: a marcação some.
    await waitFor(() => expect(screen.queryByText("2 marcadas")).not.toBeInTheDocument());
  });

  it("cliente sem telefone não envia e diz o motivo", async () => {
    CLIENTES.itens = [{ id: "c2", nome: "João Souza", documento: null, telefone: null, cidade: null, uf: null, ativo: true }];
    const dialogo = await marcarEAbrir();
    await userEvent.type(within(dialogo).getByRole("combobox"), "Jo");
    await userEvent.click(await within(dialogo).findByRole("option", { name: /João Souza/ }));

    const botao = within(dialogo).getByRole("button", { name: "Abrir no WhatsApp" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    expect(botao).toHaveAccessibleDescription("Este cliente não tem telefone cadastrado.");
    await userEvent.click(botao);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("falha no envio avisa por aviso e mantém a marcação", async () => {
    enviar.mockResolvedValue({ ok: false, erro: "Não foi possível baixar as fotos." });
    const dialogo = await marcarEAbrir();
    await escolherMaria(dialogo);
    await userEvent.click(within(dialogo).getByRole("button", { name: "Abrir no WhatsApp" }));

    expect(await screen.findByText("Não foi possível baixar as fotos.")).toBeInTheDocument();
    expect(screen.getByText("2 marcadas")).toBeInTheDocument();
  });
});

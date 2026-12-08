// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { SaldoResumo } from "@/features/estoque/movimentacao/api";

const whatsapp = vi.hoisted(() => ({ listarNumeros: vi.fn(), enfileirarMensagem: vi.fn() }));
vi.mock("@/features/whatsapp/api", () => whatsapp);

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
      { skuId: "s1", tamanho: "P", quantidade: 1, reservado: 0 },
      { skuId: "s2", tamanho: "M", quantidade: 4, reservado: 0 },
      { skuId: "s3", tamanho: "G", quantidade: 0, reservado: 0 },
    ],
  },
  { produtoId: "p2", referencia: "B-2", produto: "Pijama curto", marca: "Marca", grade: "Adulto", categoria: null, imagemUrl: null, total: 0, ativo: true, tamanhos: [{ skuId: "s4", tamanho: "U", quantidade: 0, reservado: 0 }] },
];

const NUMERO_VENDAS = { id: "n1", apelido: "Vendas", telefone: "5541988887777", status: "Conectado" };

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
  for (const f of Object.values(whatsapp)) f.mockReset();
  whatsapp.listarNumeros.mockResolvedValue([NUMERO_VENDAS]);
  whatsapp.enfileirarMensagem.mockResolvedValue({ ok: true, valor: {} });
  CLIENTES.itens = [{ id: "c1", nome: "Maria da Silva", documento: null, telefone: "11987654321", cidade: "São Paulo", uf: "SP", ativo: true }];
  (window as unknown as { clezar?: unknown }).clezar = {};
});

describe("marcar produtos no saldo", () => {
  it("a primeira coluna tem a caixa de marcar, o rodapé conta as marcadas e o envio só liga com marcação", async () => {
    await abrirTela();
    const enviar = screen.getByRole("button", { name: "Enviar no WhatsApp" });
    expect(enviar).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(screen.getByRole("checkbox", { name: "Marcar A-1" }));
    expect(enviar).toHaveAttribute("aria-disabled", "false");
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
    await userEvent.type(within(dialogo).getByRole("combobox", { name: /Enviar para/ }), "Maria");
    await userEvent.click(await within(dialogo).findByRole("option", { name: /Maria da Silva/ }));
  }

  it("escolhe o cliente e enfileira o telefone, a mensagem, o número e só as fotos que existem", async () => {
    const dialogo = await marcarEAbrir();
    expect(within(dialogo).getByText("1 foto")).toBeInTheDocument();
    expect(await within(dialogo).findByText("Sai pelo número Vendas.")).toBeInTheDocument();
    expect(within(dialogo).getByRole("button", { name: "Enviar" })).toHaveAttribute("aria-disabled", "true");

    await escolherMaria(dialogo);
    const mensagem = within(dialogo).getByRole("textbox", { name: "Mensagem" }) as HTMLTextAreaElement;
    expect(mensagem.value).toContain("Olá, Maria!");
    expect(mensagem.value).toContain("• A-1 · Pijama longo · tamanhos: P, M");
    expect(mensagem.value).toContain("• B-2 · Pijama curto · sem estoque");

    const texto = mensagem.value;
    await userEvent.click(within(dialogo).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(whatsapp.enfileirarMensagem).toHaveBeenCalledTimes(1));
    expect(whatsapp.enfileirarMensagem.mock.calls[0]![0]).toEqual({ numeroId: "n1", destino: "11987654321", texto, fotos: ["https://fotos.exemplo/a1.jpg"] });
    expect(await screen.findByText("Mensagem na fila. Ela sai em instantes pelo número Vendas.")).toBeInTheDocument();
    // Enfileirou: a marcação some.
    await waitFor(() => expect(screen.queryByText("2 marcadas")).not.toBeInTheDocument());
  });

  it("com mais de um número conectado, deixa escolher por qual enviar", async () => {
    whatsapp.listarNumeros.mockResolvedValue([
      NUMERO_VENDAS,
      { id: "n2", apelido: "Cobrança", telefone: null, status: "Conectado" },
      { id: "n3", apelido: "Reserva", telefone: null, status: "Desconectado" },
    ]);
    const dialogo = await marcarEAbrir();
    await escolherMaria(dialogo);

    await userEvent.click(await within(dialogo).findByRole("combobox", { name: "Enviar pelo número" }));
    expect(screen.queryByRole("option", { name: /Reserva/ })).not.toBeInTheDocument(); // desconectado não aparece
    await userEvent.click(await screen.findByRole("option", { name: "Cobrança" }));
    await userEvent.click(within(dialogo).getByRole("button", { name: "Enviar" }));

    await waitFor(() => expect(whatsapp.enfileirarMensagem).toHaveBeenCalledWith(expect.objectContaining({ numeroId: "n2" })));
  });

  it("sem nenhum número conectado, não envia e manda conectar um", async () => {
    whatsapp.listarNumeros.mockResolvedValue([{ ...NUMERO_VENDAS, status: "Desconectado" }]);
    const dialogo = await marcarEAbrir();
    await escolherMaria(dialogo);

    await waitFor(() =>
      expect(within(dialogo).getByRole("button", { name: "Enviar" })).toHaveAccessibleDescription("Nenhum número de WhatsApp conectado. Conecte um em Configurações da empresa."),
    );
    await userEvent.click(within(dialogo).getByRole("button", { name: "Enviar" }));
    expect(whatsapp.enfileirarMensagem).not.toHaveBeenCalled();
  });

  it("não deixa enviar mais de 10 fotos numa mensagem", async () => {
    const muitos = Array.from({ length: 11 }, (_, i): SaldoResumo => ({ ...SALDOS[0]!, produtoId: `p${i}`, referencia: `R-${i}`, imagemUrl: `https://fotos.exemplo/${i}.jpg` }));
    api.carregarSaldos.mockResolvedValue({ itens: muitos, total: 11 });
    render(
      <Provedores>
        <SaldosLista />
      </Provedores>,
    );
    await screen.findByText("R-0");
    await userEvent.click(screen.getByRole("checkbox", { name: "Marcar todas desta página" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar no WhatsApp" }));
    const dialogo = await screen.findByRole("dialog", { name: "Enviar no WhatsApp" });
    await escolherMaria(dialogo);

    await waitFor(() => expect(within(dialogo).getByRole("button", { name: "Enviar" })).toHaveAccessibleDescription(/no máximo 10 fotos/));
  });

  it("cliente sem telefone não envia e diz o motivo", async () => {
    CLIENTES.itens = [{ id: "c2", nome: "João Souza", documento: null, telefone: null, cidade: null, uf: null, ativo: true }];
    const dialogo = await marcarEAbrir();
    await userEvent.type(within(dialogo).getByRole("combobox", { name: /Enviar para/ }), "Jo");
    await userEvent.click(await within(dialogo).findByRole("option", { name: /João Souza/ }));

    const botao = within(dialogo).getByRole("button", { name: "Enviar" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    expect(botao).toHaveAccessibleDescription("Este cliente não tem telefone cadastrado.");
    await userEvent.click(botao);
    expect(whatsapp.enfileirarMensagem).not.toHaveBeenCalled();
  });

  it("recusa da API vira aviso e mantém a marcação", async () => {
    whatsapp.enfileirarMensagem.mockResolvedValue({ ok: false, erro: "Só dá para enviar fotos dos produtos da empresa." });
    const dialogo = await marcarEAbrir();
    await escolherMaria(dialogo);
    await userEvent.click(within(dialogo).getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Só dá para enviar fotos dos produtos da empresa.")).toBeInTheDocument();
    expect(screen.getByText("2 marcadas")).toBeInTheDocument();
  });
});

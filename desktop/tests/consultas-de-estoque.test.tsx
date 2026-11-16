// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import { modulosVisiveis } from "@/app/modulos";
import { HubDoModulo } from "@/features/hub/Hub";
import type { MovimentacaoResumo, SaldoResumo } from "@/features/estoque/movimentacao/api";

const api = vi.hoisted(() => ({ movimentarEstoque: vi.fn(), carregarSaldos: vi.fn(), carregarMovimentacoes: vi.fn() }));
vi.mock("@/features/estoque/movimentacao/api", () => api);
vi.mock("@/features/estoque/produtos/api", () => ({ obterProduto: vi.fn() }));
const GRADES = [
  { id: "g1", nome: "Adulto", tamanhos: ["P", "M", "G"], ativo: true },
  { id: "g2", nome: "Infantil", tamanhos: ["2", "4", "6"], ativo: true },
];
vi.mock("@/features/estoque/categorias/api", () => ({
  obterArvoreDeCategorias: vi.fn(async () => [
    { id: "k1", nome: "Feminino", caminho: "Feminino", nivel: 0, parentId: null, ativo: true, encontrada: true },
    { id: "k2", nome: "Adulto", caminho: "Feminino › Adulto", nivel: 1, parentId: "k1", ativo: true, encontrada: true },
    { id: "k3", nome: "Antiga", caminho: "Antiga", nivel: 0, parentId: null, ativo: false, encontrada: true },
  ]),
}));
vi.mock("@/features/estoque/grades/api", () => ({ carregarGrades: vi.fn(async () => ({ itens: GRADES, total: 2 })) }));

const { SaldosLista } = await import("@/features/estoque/movimentacao/SaldosLista");
const { MovimentacoesLista } = await import("@/features/estoque/movimentacao/MovimentacoesLista");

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
    imagemUrl: "http://img/a1.jpg",
    total: 5,
    ativo: true,
    tamanhos: [
      { skuId: "s1", tamanho: "P", quantidade: 1 },
      { skuId: "s2", tamanho: "M", quantidade: 4 },
      { skuId: "s3", tamanho: "G", quantidade: 0 },
    ],
  },
  { produtoId: "p2", referencia: "B-2", produto: "Pijama curto", marca: "Marca", grade: "Infantil", categoria: null, imagemUrl: null, total: 0, ativo: true, tamanhos: [{ skuId: "s4", tamanho: "U", quantidade: 0 }] },
];

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

describe("saldo de estoque", () => {
  it("lista por produto, com a foto, e a seta abre os tamanhos de cada um", async () => {
    api.carregarSaldos.mockResolvedValue({ itens: SALDOS, total: 2 });
    const { container } = render(
      <Provedores>
        <SaldosLista />
      </Provedores>,
    );

    await screen.findByText("A-1");
    expect(container.querySelector("img")).toHaveAttribute("src", "http://img/a1.jpg");
    expect(screen.queryByRole("list", { name: "Saldo por tamanho de A-1" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Mostrar os tamanhos de A-1" }));
    const tamanhos = screen.getByRole("list", { name: "Saldo por tamanho de A-1" });
    expect(within(tamanhos).getAllByRole("listitem").map((c) => c.textContent)).toEqual(["P1", "M4", "G0"]);

    await userEvent.click(screen.getByRole("button", { name: "Esconder os tamanhos de A-1" }));
    expect(screen.queryByRole("list", { name: "Saldo por tamanho de A-1" })).not.toBeInTheDocument();
  });

  it("não tem a coluna vazia do menu (só há a ação principal)", async () => {
    api.carregarSaldos.mockResolvedValue({ itens: SALDOS, total: 2 });
    render(
      <Provedores>
        <SaldosLista />
      </Provedores>,
    );
    await screen.findByText("A-1");
    expect(screen.queryByRole("columnheader", { name: "Menu" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Ação" })).toBeInTheDocument();
  });
});

/** Escolhe no campo de lista do sistema (não é o <select> nativo): abre e clica na opção. */
async function escolher(campo: HTMLElement, opcao: string) {
  await userEvent.click(campo);
  await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: opcao }));
}

async function opcoesDe(campo: HTMLElement) {
  await userEvent.click(campo);
  const rotulos = within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent);
  await userEvent.keyboard("{Escape}");
  return rotulos;
}

describe("filtros do saldo", () => {
  it("referência e produto não têm filtro (a busca já acha); o tamanho fica desabilitado até escolher a grade", async () => {
    api.carregarSaldos.mockResolvedValue({ itens: SALDOS, total: 2 });
    render(
      <Provedores>
        <SaldosLista />
      </Provedores>,
    );
    await screen.findByText("A-1");
    expect(screen.queryByRole("button", { name: "Por tamanho" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Referência|Produto/ })).not.toBeInTheDocument();
    const grade = await screen.findByRole("combobox", { name: /Grade/ });
    const tamanho = screen.getByRole("combobox", { name: /Tamanhos/ });
    expect(tamanho).toBeDisabled();

    await escolher(grade, "Infantil");
    expect(tamanho).toBeEnabled();
    expect(await opcoesDe(tamanho)).toEqual(["Todos", "2", "4", "6"]);
    await escolher(tamanho, "4");
    await waitFor(() => expect(api.carregarSaldos.mock.calls.at(-1)![0].filtros).toEqual({ grade: "g2", tamanho: "4" }));

    // Trocar a grade limpa o tamanho (ele pode nem existir na outra) e o devolve ao estado de escolher.
    await escolher(grade, "Adulto");
    await waitFor(() => expect(api.carregarSaldos.mock.calls.at(-1)![0].filtros).toEqual({ grade: "g1" }));
    expect(tamanho).toHaveValue("Todos");
    expect(await opcoesDe(tamanho)).toEqual(["Todos", "P", "M", "G"]);

    await escolher(grade, "Todos");
    await waitFor(() => expect(tamanho).toBeDisabled());
  });
});

describe("filtro de categoria do saldo", () => {
  it("lista as categorias ativas com o caminho e filtra pela escolhida", async () => {
    api.carregarSaldos.mockResolvedValue({ itens: SALDOS, total: 2 });
    render(
      <Provedores>
        <SaldosLista />
      </Provedores>,
    );
    await screen.findByText("A-1");
    const categoria = await screen.findByRole("combobox", { name: /Categoria/ });
    await waitFor(async () => expect(await opcoesDe(categoria)).toEqual(["Todos", "Feminino", "Feminino › Adulto"]));

    await escolher(categoria, "Feminino");
    await waitFor(() => expect(api.carregarSaldos.mock.calls.at(-1)![0].filtros).toEqual({ categoriaId: "k1" }));
    expect(screen.getByText("Feminino › Adulto", { selector: "td" })).toBeInTheDocument();
  });
});

describe("listas do sistema, não as nativas", () => {
  it("nenhum filtro nem o rodapé usa o <select> do navegador (que abre no padrão do macOS)", async () => {
    api.carregarSaldos.mockResolvedValue({ itens: SALDOS, total: 2 });
    const { container } = render(
      <Provedores>
        <SaldosLista />
      </Provedores>,
    );
    await screen.findByText("A-1");
    expect(container.querySelector("select")).toBeNull();

    const itens = screen.getByRole("combobox", { name: "Itens por página" });
    expect(await opcoesDe(itens)).toEqual(["10", "25", "50"]);
    await escolher(itens, "50");
    await waitFor(() => expect(api.carregarSaldos.mock.calls.at(-1)![0].tamanho).toBe(50));
  });
});

describe("movimentações de estoque", () => {
  const MOVIMENTACOES = [
    { id: "m1", data: "2026-11-01T10:00:00Z", produtoId: "p1", referencia: "A-1", produto: "Pijama", tamanho: "M", tipo: "Saida", quantidade: -3, saldoApos: 11, observacao: "Perda" },
  ] as MovimentacaoResumo[];

  it("mostra o saldo de antes (depois menos a variação) e chama a observação de justificativa", async () => {
    api.carregarMovimentacoes.mockResolvedValue({ itens: MOVIMENTACOES, total: 1 });
    render(
      <Provedores>
        <MovimentacoesLista />
      </Provedores>,
    );
    await screen.findByText("Perda");
    const linha = screen.getByText("Perda").closest("tr")!;
    const celulas = within(linha).getAllByRole("cell").map((c) => c.textContent);
    expect(celulas).toContain("14"); // 11 depois de tirar 3: eram 14
    expect(celulas).toContain("11");
    expect(screen.getByRole("columnheader", { name: "Saldo antes" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Justificativa" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Observação" })).not.toBeInTheDocument();
  });

  it("o botão Consultar é só a lupa e pede a lista de novo com os mesmos filtros, sem recarregar o app", async () => {
    api.carregarMovimentacoes.mockResolvedValue({ itens: MOVIMENTACOES, total: 1 });
    render(
      <Provedores>
        <MovimentacoesLista />
      </Provedores>,
    );
    await screen.findByText("Perda");
    expect(api.carregarMovimentacoes).toHaveBeenCalledTimes(1);
    const primeira = api.carregarMovimentacoes.mock.calls[0]![0];

    await userEvent.click(screen.getByRole("button", { name: "Consultar" }));
    await waitFor(() => expect(api.carregarMovimentacoes).toHaveBeenCalledTimes(2));
    expect(api.carregarMovimentacoes.mock.calls[1]![0]).toEqual(primeira);
  });
});

describe("menu do estoque", () => {
  it("o menu de padrões aparece só para o administrador", () => {
    expect(modulosVisiveis(true, true).some((m) => m.id === "exemplo")).toBe(true);
    expect(modulosVisiveis(true, false).some((m) => m.id === "exemplo")).toBe(false);
  });

  it("Produtos é o primeiro cadastro", () => {
    const estoque = modulosVisiveis(true, true).find((m) => m.id === "estoque")!;
    expect(estoque.frentes?.cadastros?.[0]?.rotulo).toBe("Produtos");
  });

  it("a tela do módulo mostra Produtos antes dos demais cadastros", () => {
    const estoque = modulosVisiveis(true, true).find((m) => m.id === "estoque")!;
    render(
      <Provedores>
        <HubDoModulo modulo={estoque} />
      </Provedores>,
    );
    const cadastros = screen.getByRole("region", { name: "Cadastros" });
    expect(within(cadastros).getAllByRole("button")[0]).toHaveTextContent("Produtos");
  });
});

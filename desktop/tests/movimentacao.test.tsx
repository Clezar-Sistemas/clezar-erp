// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { ProdutoCompleto } from "@/features/estoque/produtos/api";

const api = vi.hoisted(() => ({ movimentarEstoque: vi.fn(), carregarSaldos: vi.fn(), carregarMovimentacoes: vi.fn() }));
const produtos = vi.hoisted(() => ({ obterProduto: vi.fn() }));

vi.mock("@/features/estoque/movimentacao/api", () => api);
vi.mock("@/features/estoque/produtos/api", () => produtos);

const { MovimentarEstoque, lerVariacao } = await import("@/features/estoque/movimentacao/MovimentarEstoque");

function produto(): ProdutoCompleto {
  return {
    id: "p1",
    referencia: "R001",
    nome: "Pijama longo",
    marcaId: "m1",
    marca: "Marca",
    categoriaId: null,
    categoria: null,
    colecaoId: null,
    colecao: null,
    composicaoId: null,
    composicao: null,
    fechado: false,
    gradeId: "g1",
    grade: "Adulto",
    precoVarejo: 10,
    precoPorTamanho: false,
    precoAtacado: 8,
    custo: null,
    ativo: true,
    selos: [],
    skus: [
      { id: "s1", tamanhoId: "t1", tamanho: "P", saldo: 5 },
      { id: "s2", tamanhoId: "t2", tamanho: "M", saldo: 0 },
      { id: "s3", tamanhoId: "t3", tamanho: "G", saldo: 2 },
    ],
    imagens: [],
    versao: 1,
  };
}

function abrir(aoMovimentar = vi.fn(), aoFechar = vi.fn()) {
  render(
    <ToastProvider>
      <MovimentarEstoque produtoId="p1" aoFechar={aoFechar} aoMovimentar={aoMovimentar} />
    </ToastProvider>,
  );
  return { aoMovimentar, aoFechar };
}

beforeEach(() => {
  for (const f of [...Object.values(api), ...Object.values(produtos)]) f.mockReset();
  produtos.obterProduto.mockResolvedValue({ registro: produto(), status: 200 });
});

describe("variação digitada", () => {
  it("em entrada e saída é sempre positiva; só o ajuste aceita sinal; vazio e lixo valem zero", () => {
    expect(lerVariacao("5", "Entrada")).toBe(5);
    expect(lerVariacao("-5", "Saida")).toBe(5);
    expect(lerVariacao("-5", "Ajuste")).toBe(-5);
    expect(lerVariacao("+3", "Ajuste")).toBe(3);
    expect(lerVariacao("", "Ajuste")).toBe(0);
    expect(lerVariacao("-", "Ajuste")).toBe(0);
    expect(lerVariacao("abc", "Entrada")).toBe(0);
  });
});

describe("movimentar estoque", () => {
  it("mostra os tamanhos com o saldo de cada um e só deixa lançar com alguma quantidade", async () => {
    abrir();

    expect(await screen.findByText("Pijama longo")).toBeInTheDocument();
    expect(screen.getByLabelText("Quantidade do tamanho P")).toBeInTheDocument();
    expect(screen.getByLabelText("Quantidade do tamanho M")).toBeInTheDocument();
    expect(screen.getByLabelText("Quantidade do tamanho G")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lançar" })).toHaveAttribute("aria-disabled", "true");

    await userEvent.type(screen.getByLabelText("Quantidade do tamanho M"), "7");
    expect(screen.getByRole("button", { name: "Lançar" })).not.toHaveAttribute("aria-disabled");
  });

  it("lança só os tamanhos com quantidade, com o tipo escolhido, e avisa quem chamou", async () => {
    api.movimentarEstoque.mockResolvedValue({ ok: true, registro: produto() });
    const { aoMovimentar, aoFechar } = abrir();
    await screen.findByText("Pijama longo");

    await userEvent.click(screen.getByRole("button", { name: "Saída" }));
    await userEvent.type(screen.getByLabelText("Quantidade do tamanho P"), "3");
    await userEvent.type(screen.getByLabelText("Observação (opcional)"), "Perda");
    await userEvent.click(screen.getByRole("button", { name: "Lançar" }));

    await waitFor(() => expect(api.movimentarEstoque).toHaveBeenCalledOnce());
    expect(api.movimentarEstoque.mock.calls[0]?.[0]).toEqual({ produtoId: "p1", tipo: "Saida", observacao: "Perda", itens: [{ skuId: "s1", quantidade: 3 }] });
    await waitFor(() => expect(aoMovimentar).toHaveBeenCalledOnce());
    expect(aoFechar).toHaveBeenCalled();
  });

  it("o ajuste exige o motivo e aceita variação negativa", async () => {
    api.movimentarEstoque.mockResolvedValue({ ok: true, registro: produto() });
    abrir();
    await screen.findByText("Pijama longo");

    await userEvent.click(screen.getByRole("button", { name: "Ajuste" }));
    await userEvent.type(screen.getByLabelText("Quantidade do tamanho P"), "-2");
    expect(screen.getByRole("button", { name: "Lançar" })).toHaveAttribute("aria-disabled", "true");

    await userEvent.type(screen.getByLabelText("Motivo"), "Contagem");
    await userEvent.click(screen.getByRole("button", { name: "Lançar" }));

    await waitFor(() => expect(api.movimentarEstoque).toHaveBeenCalledOnce());
    expect(api.movimentarEstoque.mock.calls[0]?.[0]).toMatchObject({ tipo: "Ajuste", observacao: "Contagem", itens: [{ skuId: "s1", quantidade: -2 }] });
  });

  it("mostra quanto o saldo fica e o erro do servidor, sem fechar", async () => {
    api.movimentarEstoque.mockResolvedValue({ ok: false, erro: "Corrija os campos indicados.", campos: { itens: "O saldo do tamanho P não basta para essa saída." } });
    const { aoFechar } = abrir();
    await screen.findByText("Pijama longo");

    await userEvent.click(screen.getByRole("button", { name: "Saída" }));
    await userEvent.type(screen.getByLabelText("Quantidade do tamanho P"), "9");
    // Saldo 5, tirando 9: fica -4 (marcado como erro), mas quem decide é o servidor.
    expect(screen.getByText("-4")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Lançar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("O saldo do tamanho P não basta para essa saída.");
    expect(aoFechar).not.toHaveBeenCalled();
  });

  it("avisa quando não consegue carregar o produto", async () => {
    produtos.obterProduto.mockResolvedValue({ registro: undefined, status: 500 });
    abrir();

    expect(await screen.findByText("Não foi possível carregar o produto.")).toBeInTheDocument();
  });
});

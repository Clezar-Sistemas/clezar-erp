// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { CategoriaFinanceiraCompleto, CategoriaFinanceiraResumo } from "@/features/financeiro/categorias/api";

const api = vi.hoisted(() => ({
  carregarCategoriasFinanceiras: vi.fn(),
  obterArvoreDeCategoriasFinanceiras: vi.fn(),
  obterCategoriaFinanceira: vi.fn(),
  criarCategoriaFinanceira: vi.fn(),
  atualizarCategoriaFinanceira: vi.fn(),
  alterarSituacaoDeCategoriaFinanceira: vi.fn(),
}));

vi.mock("@/features/financeiro/categorias/api", () => api);

const { CategoriaFinanceiraFormulario } = await import("@/features/financeiro/categorias/CategoriaFinanceiraFormulario");
const { CategoriasFinanceirasLista } = await import("@/features/financeiro/categorias/CategoriasFinanceirasLista");
const { paraPedido, deCategoriaParaValores } = await import("@/features/financeiro/categorias/valores");

function resumo(id: string, caminho: string, natureza: "Receita" | "Despesa", parentId: string | null = null, ativo = true): CategoriaFinanceiraResumo {
  return { id, nome: caminho.split(" › ").at(-1)!, natureza, caminho, nivel: caminho.split(" › ").length, parentId, ativo, encontrada: true };
}

const ARVORE = [
  resumo("d", "Despesas", "Despesa"),
  resumo("d1", "Despesas › Pessoal", "Despesa", "d"),
  resumo("r", "Receitas", "Receita"),
];

function Provedores({ children, rota }: { children: React.ReactNode; rota: string }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <AtalhosProvider>
          <NavegacaoProvider inicial={rota}>{children}</NavegacaoProvider>
        </AtalhosProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  api.obterArvoreDeCategoriasFinanceiras.mockResolvedValue(ARVORE);
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

describe("conversão do formulário", () => {
  it("vazio vira categoria principal e a natureza vai no pedido", () => {
    expect(paraPedido({ nome: " Frete ", parentId: "", natureza: "Despesa" }, null)).toEqual({ nome: "Frete", parentId: null, natureza: "Despesa", versao: null });
    expect(paraPedido({ nome: "Frete", parentId: "d", natureza: "Despesa" }, 3)).toEqual({ nome: "Frete", parentId: "d", natureza: "Despesa", versao: 3 });
  });

  it("o servidor vira o formulário, com a categoria de cima vazia na principal", () => {
    const c: CategoriaFinanceiraCompleto = { id: "d", nome: "Despesas", natureza: "Despesa", parentId: null, caminho: "Despesas", ativo: true, versao: 1 };
    expect(deCategoriaParaValores(c)).toEqual({ nome: "Despesas", parentId: "", natureza: "Despesa" });
    expect(deCategoriaParaValores({ ...c, parentId: "x" }).parentId).toBe("x");
  });
});

describe("cadastro de categoria financeira", () => {
  it("a principal escolhe a natureza e cria sem categoria de cima", async () => {
    api.criarCategoriaFinanceira.mockResolvedValue({ ok: true, registro: { id: "n", nome: "Impostos", natureza: "Despesa", parentId: null, caminho: "Impostos", ativo: true, versao: 1 } });
    render(
      <Provedores rota="financeiro/categorias/novo">
        <CategoriaFinanceiraFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Impostos");
    expect(screen.getByLabelText("Natureza")).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar categoria" }));

    await waitFor(() => expect(api.criarCategoriaFinanceira).toHaveBeenCalledOnce());
    expect(api.criarCategoriaFinanceira.mock.calls[0]?.[0]).toEqual({ nome: "Impostos", parentId: null, natureza: "Despesa", versao: null });
  });

  it("escolher a categoria de cima trava a natureza na dela", async () => {
    render(
      <Provedores rota="financeiro/categorias/novo">
        <CategoriaFinanceiraFormulario />
      </Provedores>,
    );

    await screen.findByLabelText("Dentro de");
    await userEvent.type(screen.getByLabelText("Dentro de"), "receitas");
    await userEvent.click(await screen.findByRole("option", { name: /Receitas/ }));

    // O valor herdado entra num efeito logo depois de o campo travar: espera por ele, não só pelo travamento.
    await waitFor(() => expect(screen.getByLabelText("Natureza")).toHaveValue("Receita"));
    expect(screen.getByLabelText("Natureza")).toBeDisabled();
  });

  it("'Nova subcategoria' abre já dentro da escolhida, com a natureza dela, e salva com ela como pai", async () => {
    api.criarCategoriaFinanceira.mockResolvedValue({ ok: true, registro: { id: "n", nome: "Frete", natureza: "Receita", parentId: "r", caminho: "Receitas › Frete", ativo: true, versao: 1 } });
    render(
      <Provedores rota="financeiro/categorias/novo/r">
        <CategoriaFinanceiraFormulario de="r" />
      </Provedores>,
    );

    await waitFor(() => expect(screen.getByLabelText("Natureza")).toHaveValue("Receita"));
    expect(screen.getByLabelText("Natureza")).toBeDisabled();
    expect(screen.getByLabelText("Dentro de")).toHaveValue("Receitas");

    await userEvent.type(screen.getByLabelText("Nome"), "Frete");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar categoria" }));
    await waitFor(() => expect(api.criarCategoriaFinanceira).toHaveBeenCalledOnce());
    expect(api.criarCategoriaFinanceira.mock.calls[0]?.[0]).toEqual({ nome: "Frete", parentId: "r", natureza: "Receita", versao: null });
  });

  it("a edição de uma subcategoria mostra o lugar dela na árvore e envia a versão carregada", async () => {
    const pessoal: CategoriaFinanceiraCompleto = { id: "d1", nome: "Pessoal", natureza: "Despesa", parentId: "d", caminho: "Despesas › Pessoal", ativo: true, versao: 7 };
    api.obterCategoriaFinanceira.mockResolvedValue({ registro: pessoal, status: 200 });
    api.atualizarCategoriaFinanceira.mockResolvedValue({ ok: true, registro: { ...pessoal, versao: 8 } });
    render(
      <Provedores rota="financeiro/categorias/d1/editar">
        <CategoriaFinanceiraFormulario id="d1" editar />
      </Provedores>,
    );

    expect(await screen.findByLabelText("Nome")).toHaveValue("Pessoal");
    await waitFor(() => expect(screen.getByLabelText("Dentro de")).toHaveValue("Despesas"));
    await waitFor(() => expect(screen.getByLabelText("Natureza")).toBeDisabled());

    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(api.atualizarCategoriaFinanceira).toHaveBeenCalledOnce());
    expect(api.atualizarCategoriaFinanceira.mock.calls[0]).toEqual(["d1", { nome: "Pessoal", parentId: "d", natureza: "Despesa", versao: 7 }]);
  });

  it("na edição, a própria categoria e as de baixo não aparecem para ela escolher como a de cima", async () => {
    api.obterCategoriaFinanceira.mockResolvedValue({ registro: { id: "d", nome: "Despesas", natureza: "Despesa", parentId: null, caminho: "Despesas", ativo: true, versao: 2 }, status: 200 });
    render(
      <Provedores rota="financeiro/categorias/d/editar">
        <CategoriaFinanceiraFormulario id="d" editar />
      </Provedores>,
    );

    await screen.findByLabelText("Nome");
    await userEvent.click(screen.getByLabelText("Dentro de"));
    expect(await screen.findByRole("option", { name: /Receitas/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Despesas/ })).not.toBeInTheDocument();
  });

  it("avisa quando não consegue carregar a árvore, sem impedir o cadastro", async () => {
    api.obterArvoreDeCategoriasFinanceiras.mockRejectedValue(new Error("falhou"));
    render(
      <Provedores rota="financeiro/categorias/novo">
        <CategoriaFinanceiraFormulario />
      </Provedores>,
    );

    expect(await screen.findByText(/Não foi possível carregar as categorias/)).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toBeEnabled();
  });
});

describe("lista de categorias financeiras", () => {
  const abrir = () =>
    render(
      <Provedores rota="financeiro/categorias">
        <CategoriasFinanceirasLista />
      </Provedores>,
    );

  it("mostra a árvore recuada pelo nível, com a natureza de cada uma", async () => {
    api.carregarCategoriasFinanceiras.mockResolvedValue({ itens: ARVORE, total: 3 });
    abrir();

    expect(await screen.findByText("Pessoal")).toBeInTheDocument();
    const pessoal = screen.getByText("Pessoal").closest("[data-nivel]");
    expect(pessoal).toHaveAttribute("data-nivel", "2");
    expect(screen.getByText("Despesas").closest("[data-nivel]")).toHaveAttribute("data-nivel", "1");
    expect(screen.getAllByText("Despesa").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Receita").length).toBeGreaterThan(0);
  });

  it("recolhe e expande as subcategorias", async () => {
    api.carregarCategoriasFinanceiras.mockResolvedValue({ itens: ARVORE, total: 3 });
    abrir();

    await screen.findByText("Pessoal");
    await userEvent.click(screen.getByRole("button", { name: "Recolher Despesas" }));
    expect(screen.queryByText("Pessoal")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Expandir Despesas" }));
    expect(screen.getByText("Pessoal")).toBeInTheDocument();
  });

  it("traz 'Nova subcategoria' em cada linha", async () => {
    api.carregarCategoriasFinanceiras.mockResolvedValue({ itens: ARVORE, total: 3 });
    abrir();

    await screen.findByText("Pessoal");
    await userEvent.click(screen.getAllByRole("button", { name: /Mais opções/ })[0]!);
    expect(await screen.findByRole("menuitem", { name: "Nova subcategoria" })).toBeInTheDocument();
  });
});

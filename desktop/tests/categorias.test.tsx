// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { CategoriaCompleta, CategoriaResumo } from "@/features/estoque/categorias/api";

const api = vi.hoisted(() => ({
  obterCategoria: vi.fn(),
  criarCategoria: vi.fn(),
  atualizarCategoria: vi.fn(),
  alterarSituacaoDaCategoria: vi.fn(),
  carregarCategorias: vi.fn(),
  obterArvoreDeCategorias: vi.fn(),
}));

vi.mock("@/features/estoque/categorias/api", () => api);

const { CategoriaFormulario } = await import("@/features/estoque/categorias/CategoriaFormulario");
const { opcoesDeCategoriaDeCima, paraPedido, deCategoriaParaValores } = await import("@/features/estoque/categorias/valores");

function resumo(id: string, nome: string, caminho: string, parentId: string | null, ativo = true): CategoriaResumo {
  return { id, nome, caminho, nivel: caminho.split(" › ").length, parentId, ativo };
}

// Cada categoria vem antes das suas filhas, como o servidor entrega.
const ARVORE: CategoriaResumo[] = [
  resumo("f", "Feminino", "Feminino", null),
  resumo("a", "Adulto", "Feminino › Adulto", "f"),
  resumo("c", "Curto", "Feminino › Adulto › Curto", "a"),
  resumo("i", "Infantil", "Infantil", null),
  resumo("x", "Antiga", "Antiga", null, false),
];

function completa(extra: Partial<CategoriaCompleta> = {}): CategoriaCompleta {
  return { id: "a", nome: "Adulto", parentId: "f", caminho: "Feminino › Adulto", ativo: true, versao: 3, ...extra };
}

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
  api.obterArvoreDeCategorias.mockResolvedValue(ARVORE);
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

describe("opções de categoria de cima", () => {
  it("no cadastro novo oferece as ativas, sem as desativadas", () => {
    expect(opcoesDeCategoriaDeCima(ARVORE, null, "").map((c) => c.id)).toEqual(["f", "a", "c", "i"]);
  });

  it("na edição tira a própria categoria e tudo que está abaixo dela", () => {
    expect(opcoesDeCategoriaDeCima(ARVORE, "f", "").map((c) => c.id)).toEqual(["i"]);
    expect(opcoesDeCategoriaDeCima(ARVORE, "a", "f").map((c) => c.id)).toEqual(["f", "i"]);
    expect(opcoesDeCategoriaDeCima(ARVORE, "c", "a").map((c) => c.id)).toEqual(["f", "a", "i"]);
  });

  it("mantém a de cima atual mesmo desativada, para a tela não perder o valor", () => {
    expect(opcoesDeCategoriaDeCima(ARVORE, "c", "x").map((c) => c.id)).toContain("x");
  });
});

describe("conversão do formulário", () => {
  it("vazio vira raiz (nula) e a versão só vai na edição", () => {
    expect(paraPedido({ nome: "  Feminino ", parentId: "" }, null)).toEqual({ nome: "Feminino", parentId: null, versao: null });
    expect(paraPedido({ nome: "Adulto", parentId: "f" }, 3)).toEqual({ nome: "Adulto", parentId: "f", versao: 3 });
    expect(deCategoriaParaValores(completa({ parentId: null }))).toEqual({ nome: "Adulto", parentId: "" });
  });
});

describe("cadastro de categoria", () => {
  it("o cadastro novo cria uma categoria principal quando nada é escolhido", async () => {
    api.criarCategoria.mockResolvedValue({ ok: true, registro: completa({ parentId: null }) });
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    expect(screen.getByRole("heading", { name: "Nova categoria" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), "Feminino");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar categoria" }));

    await waitFor(() => expect(api.criarCategoria).toHaveBeenCalledOnce());
    expect(api.criarCategoria.mock.calls[0]?.[0]).toEqual({ nome: "Feminino", parentId: null, versao: null });
  });

  it("a edição carrega, mantém o lugar na árvore e envia a versão carregada", async () => {
    api.obterCategoria.mockResolvedValue({ registro: completa(), status: 200 });
    api.atualizarCategoria.mockResolvedValue({ ok: true, registro: completa({ versao: 4 }) });
    render(
      <Provedores rota="estoque/categorias/a/editar">
        <CategoriaFormulario id="a" editar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Adulto")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(api.atualizarCategoria).toHaveBeenCalledOnce());
    expect(api.atualizarCategoria.mock.calls[0]?.[0]).toBe("a");
    expect(api.atualizarCategoria.mock.calls[0]?.[1]).toEqual({ nome: "Adulto 2", parentId: "f", versao: 3 });
  });

  it("mostra no campo o erro de ciclo ou de profundidade devolvido pelo servidor", async () => {
    api.criarCategoria.mockResolvedValue({ ok: false, campos: { parentId: "A árvore de categorias não pode ter tantos níveis." } });
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Fundo");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar categoria" }));

    expect(await screen.findByText("A árvore de categorias não pode ter tantos níveis.")).toBeInTheDocument();
  });

  it("avisa quando não consegue carregar as categorias do seletor, sem impedir o cadastro", async () => {
    api.obterArvoreDeCategorias.mockRejectedValue(new Error("falhou"));
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    expect(await screen.findByText(/Não foi possível carregar as categorias/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cadastrar categoria" })).toBeInTheDocument();
  });

  it("desativada mostra o aviso da categoria", async () => {
    api.obterCategoria.mockResolvedValue({ registro: completa({ ativo: false }), status: 200 });
    render(
      <Provedores rota="estoque/categorias/a">
        <CategoriaFormulario id="a" />
      </Provedores>,
    );

    expect(await screen.findByText("Categoria desativada: não aparece nas buscas de produto.")).toBeInTheDocument();
  });
});

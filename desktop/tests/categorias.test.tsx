// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider, useAbas } from "@/app/navegacao";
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
const { CategoriasLista } = await import("@/features/estoque/categorias/CategoriasLista");
const { CategoriasRotas } = await import("@/features/estoque/categorias/CategoriasRotas");
const { opcoesDeCategoriaDeCima, paraPedido, deCategoriaParaValores, filtrarNaArvore } = await import("@/features/estoque/categorias/valores");

function resumo(id: string, nome: string, caminho: string, parentId: string | null, ativo = true): CategoriaResumo {
  return { id, nome, caminho, nivel: caminho.split(" › ").length, parentId, ativo, encontrada: true };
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

// Duas árvores com "Curto": sem o caminho, as duas linhas seriam iguais.
const DUAS_ARVORES: CategoriaResumo[] = [
  resumo("f", "Feminino", "Feminino", null),
  resumo("fa", "Adulto", "Feminino › Adulto", "f"),
  resumo("fc", "Curto", "Feminino › Adulto › Curto", "fa"),
  resumo("fl", "Longo", "Feminino › Adulto › Longo", "fa"),
  resumo("m", "Masculino", "Masculino", null),
  resumo("ma", "Adulto", "Masculino › Adulto", "m"),
  resumo("mc", "Curto", "Masculino › Adulto › Curto", "ma"),
  resumo("i", "Infantil", "Infantil", null),
];

describe("filtro do seletor em árvore", () => {
  it("cada achada vem no lugar dela, com as de cima e as de baixo só como contexto", () => {
    const achadas = filtrarNaArvore(DUAS_ARVORES, "curto");
    expect(achadas.map((c) => [c.caminho, c.encontrada])).toEqual([
      ["Feminino", false],
      ["Feminino › Adulto", false],
      ["Feminino › Adulto › Curto", true],
      ["Masculino", false],
      ["Masculino › Adulto", false],
      ["Masculino › Adulto › Curto", true],
    ]);

    // Achar "Adulto" (pelo caminho) traz o que está abaixo e as de cima; o texto ignora acento e caixa.
    expect(filtrarNaArvore(DUAS_ARVORES, "ADULTO › lon").map((c) => c.id)).toEqual(["f", "fa", "fl"]);
    expect(filtrarNaArvore(DUAS_ARVORES, "nada")).toEqual([]);
  });

  it("só considera as categorias que podem ser escolhidas: se a de cima não está na lista, a subida para ali", () => {
    const semAdulto = DUAS_ARVORES.filter((c) => c.id !== "fa");

    // O "Curto" da Feminino perdeu o pai na lista: continua achado, mas sem as de cima. O da Masculino segue completo.
    expect(filtrarNaArvore(semAdulto, "curto").map((c) => c.id)).toEqual(["fc", "m", "ma", "mc"]);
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
  it("mostra no topo a seção 'Dados da categoria' mesmo sendo a única, e as ações ficam no rodapé", async () => {
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    const secoes = await screen.findByRole("navigation", { name: "Seções do formulário" });
    // Já vem selecionada (destacada), sem precisar rolar nem clicar.
    expect(within(secoes).getByRole("button", { name: "Dados da categoria" })).toHaveAttribute("aria-current", "true");

    // Cancelar e Cadastrar não estão na barra de cima, e sim no rodapé, depois do conteúdo.
    const barra = secoes.parentElement!;
    expect(within(barra).queryByRole("button", { name: "Cancelar" })).not.toBeInTheDocument();
    expect(within(barra).queryByRole("button", { name: "Cadastrar categoria" })).not.toBeInTheDocument();
    const rodape = screen.getByRole("button", { name: "Cadastrar categoria" }).closest(".sticky")!;
    expect(rodape).toHaveClass("bottom-0");
    expect(within(rodape as HTMLElement).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
  });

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

  it("o seletor mostra as categorias na árvore, recuadas, e o campo fechado mostra o caminho da escolhida", async () => {
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    const campo = screen.getByRole("combobox");
    await waitFor(() => expect(screen.queryByPlaceholderText("Carregando categorias...")).not.toBeInTheDocument());
    await userEvent.click(campo);

    const opcoes = await screen.findAllByRole("option");
    expect(opcoes.map((o) => o.textContent)).toEqual(["Nenhuma (categoria principal)", "Feminino", "Adulto", "Curto", "Infantil"]);
    const nivel = (nome: string) => screen.getByRole("option", { name: nome }).querySelector("[data-nivel]") as HTMLElement;
    expect(nivel("Feminino")).toHaveStyle({ paddingLeft: "0px" });
    expect(nivel("Adulto")).toHaveStyle({ paddingLeft: "24px" });
    expect(nivel("Curto")).toHaveStyle({ paddingLeft: "48px" });
    expect(nivel("Curto").querySelector("svg")).not.toBeNull();

    // Escolhida, a opção vira o caminho inteiro no campo (o texto da opção, não o desenho da lista).
    await userEvent.click(screen.getByRole("option", { name: "Curto" }));
    expect(screen.getByRole("combobox")).toHaveValue("Feminino › Adulto › Curto");
  });

  it("ao digitar, o seletor mostra cada achada na árvore dela, com o contexto esmaecido, e Enter escolhe a primeira achada", async () => {
    api.obterArvoreDeCategorias.mockResolvedValue(DUAS_ARVORES);
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    await waitFor(() => expect(screen.queryByPlaceholderText("Carregando categorias...")).not.toBeInTheDocument());
    await userEvent.type(screen.getByRole("combobox"), "curto");

    const opcoes = await screen.findAllByRole("option");
    expect(opcoes.map((o) => o.textContent)).toEqual(["Feminino", "Adulto", "Curto", "Masculino", "Adulto", "Curto"]);
    expect(opcoes.map((o) => o.querySelector("[data-encontrada]")!.getAttribute("data-encontrada"))).toEqual(["false", "false", "true", "false", "false", "true"]);
    expect(opcoes[0]).toHaveClass("text-suave");
    expect(opcoes[2]).not.toHaveClass("text-suave");

    // O contexto também é escolhível, mas Enter vai para a primeira achada, não para "Feminino" lá em cima.
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("combobox")).toHaveValue("Feminino › Adulto › Curto");
  });

  it("o que se digita no seletor só filtra: sair sem escolher volta ao que estava e o pedido não leva texto solto", async () => {
    api.obterArvoreDeCategorias.mockResolvedValue(DUAS_ARVORES);
    api.criarCategoria.mockResolvedValue({ ok: true, registro: completa({ parentId: null }) });
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    await waitFor(() => expect(screen.queryByPlaceholderText("Carregando categorias...")).not.toBeInTheDocument());
    await userEvent.type(screen.getByRole("combobox"), "curto");
    await userEvent.tab();
    // Sem escolher, o que foi digitado some e o campo volta ao que estava (nenhuma: categoria principal, campo vazio).
    expect(screen.getByRole("combobox")).toHaveValue("");

    await userEvent.type(screen.getByLabelText("Nome"), "Camisola");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar categoria" }));
    await waitFor(() => expect(api.criarCategoria).toHaveBeenCalledOnce());
    expect(api.criarCategoria.mock.calls[0]?.[0]).toEqual({ nome: "Camisola", parentId: null, versao: null });
  });

  it("escolher 'Nenhuma (categoria principal)' deixa o campo vazio, e a opção continua com o texto na lista", async () => {
    api.obterCategoria.mockResolvedValue({ registro: completa(), status: 200 });
    render(
      <Provedores rota="estoque/categorias/a/editar">
        <CategoriaFormulario id="a" editar />
      </Provedores>,
    );

    await waitFor(() => expect(screen.getByRole("combobox")).toHaveValue("Feminino"));
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "Nenhuma (categoria principal)" }));

    expect(screen.getByRole("combobox")).toHaveValue("");
    await userEvent.click(screen.getByRole("combobox"));
    expect(await screen.findByRole("option", { name: "Nenhuma (categoria principal)" })).toBeInTheDocument();
  });

  it("depois de escolher 'Nenhuma', digitar no campo começa do zero, sem o texto da opção na frente", async () => {
    api.obterArvoreDeCategorias.mockResolvedValue(DUAS_ARVORES);
    render(
      <Provedores rota="estoque/categorias/novo">
        <CategoriaFormulario />
      </Provedores>,
    );

    await waitFor(() => expect(screen.queryByPlaceholderText("Carregando categorias...")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "Nenhuma (categoria principal)" }));
    expect(screen.getByRole("combobox")).toHaveValue("");

    await userEvent.type(screen.getByRole("combobox"), "curto");

    expect(screen.getByRole("combobox")).toHaveValue("curto");
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["Feminino", "Adulto", "Curto", "Masculino", "Adulto", "Curto"]);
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

describe("lista de categorias", () => {
  it("mostra a árvore recuada pelo nível, sem seta em L (só a de recolher) e sem o caminho escrito", async () => {
    api.carregarCategorias.mockResolvedValue({ itens: ARVORE.filter((c) => c.ativo), total: 4 });
    render(
      <Provedores rota="estoque/categorias">
        <CategoriasLista />
      </Provedores>,
    );

    await screen.findByText("Feminino");
    const nivel = (nome: string) => screen.getByText(nome).closest("[data-nivel]") as HTMLElement;

    expect(nivel("Feminino")).toHaveAttribute("data-nivel", "1");
    expect(nivel("Feminino")).toHaveStyle({ paddingLeft: "0px" });
    expect(nivel("Adulto")).toHaveStyle({ paddingLeft: "24px" });
    expect(nivel("Curto")).toHaveStyle({ paddingLeft: "48px" });
    // As principais em destaque, as demais com a seta; o caminho inteiro só na dica.
    expect(screen.getByText("Feminino")).toHaveClass("font-semibold");
    expect(screen.getByText("Curto")).not.toHaveClass("font-semibold");
    expect(nivel("Curto").querySelector("svg")).toBeNull();
    expect(nivel("Adulto").querySelectorAll("svg")).toHaveLength(1);
    expect(nivel("Curto")).toHaveAttribute("title", "Feminino › Adulto › Curto");
    expect(screen.queryByText("Feminino › Adulto › Curto")).not.toBeInTheDocument();
  });

  it("recolhe e expande as subcategorias de uma categoria", async () => {
    api.carregarCategorias.mockResolvedValue({ itens: ARVORE.filter((c) => c.ativo), total: 4 });
    render(
      <Provedores rota="estoque/categorias">
        <CategoriasLista />
      </Provedores>,
    );
    await screen.findByText("Feminino");
    expect(screen.getByText("Curto")).toBeInTheDocument();

    // Recolher o nível do meio esconde só o que está embaixo dele.
    await userEvent.click(screen.getByRole("button", { name: "Recolher Adulto" }));
    expect(screen.queryByText("Curto")).not.toBeInTheDocument();
    expect(screen.getByText("Adulto")).toBeInTheDocument();

    // Recolher a de cima esconde tudo; expandir de novo traz de volta o que estava aberto (o Adulto continua recolhido).
    await userEvent.click(screen.getByRole("button", { name: "Recolher Feminino" }));
    expect(screen.queryByText("Adulto")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Expandir Feminino" }));
    expect(screen.getByText("Adulto")).toBeInTheDocument();
    expect(screen.queryByText("Curto")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Expandir Adulto" }));
    expect(screen.getByText("Curto")).toBeInTheDocument();
  });
});

describe("lista de categorias numa busca", () => {
  it("as categorias que só dão contexto saem esmaecidas e as achadas, não", async () => {
    api.carregarCategorias.mockResolvedValue({
      itens: [
        { ...resumo("f", "Feminino", "Feminino", null), encontrada: false },
        { ...resumo("a", "Adulto", "Feminino › Adulto", "f"), encontrada: false },
        resumo("c", "Curto", "Feminino › Adulto › Curto", "a"),
      ],
      total: 3,
    });
    render(
      <Provedores rota="estoque/categorias">
        <CategoriasLista />
      </Provedores>,
    );

    await screen.findByText("Feminino");
    expect(screen.getByText("Feminino")).toHaveClass("text-suave");
    expect(screen.getByText("Adulto")).toHaveClass("text-suave");
    expect(screen.getByText("Curto")).not.toHaveClass("text-suave");
  });
});

describe("nova subcategoria", () => {
  function AbasAbertas() {
    const { abas } = useAbas();
    return <output data-testid="abas">{abas.map((a) => a.rota).join(",")}</output>;
  }

  async function menuDe(nome: string) {
    const linha = (await screen.findByText(nome)).closest("tr")!;
    await userEvent.click(within(linha).getByRole("button", { name: "Mais opções" }));
  }

  it("o menu da linha traz 'Nova subcategoria' primeiro e abre o cadastro novo dentro daquela categoria", async () => {
    api.carregarCategorias.mockResolvedValue({ itens: ARVORE.filter((c) => c.ativo), total: 4 });
    render(
      <Provedores rota="estoque/categorias">
        <AbasAbertas />
        <CategoriasLista />
      </Provedores>,
    );

    await menuDe("Feminino");
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Nova subcategoria", "Visualizar", "Duplicar", "Inativar"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Nova subcategoria" }));

    await waitFor(() => expect(screen.getByTestId("abas")).toHaveTextContent("estoque/categorias/novo/f"));
  });

  it("a ação existe no botão direito e fica indisponível, com o motivo, para categoria desativada ou no último nível", async () => {
    const fundo = resumo("n8", "Oitavo", "A › B › C › D › E › F › G › Oitavo", "n7");
    api.carregarCategorias.mockResolvedValue({ itens: [ARVORE[0]!, ARVORE[4]!, fundo], total: 3 });
    render(
      <Provedores rota="estoque/categorias">
        <CategoriasLista />
      </Provedores>,
    );

    // Botão direito na linha abre o mesmo menu.
    fireEvent.contextMenu((await screen.findByText("Feminino")).closest("tr")!);
    expect(screen.getByRole("menuitem", { name: "Nova subcategoria" })).not.toHaveAttribute("aria-disabled");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    await userEvent.keyboard("{Escape}");
    await menuDe("Antiga");
    expect(screen.getByRole("menuitem", { name: "Nova subcategoria" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("menuitem", { name: "Nova subcategoria" })).toHaveAttribute("title", "Categoria desativada: reative antes de criar subcategorias.");
    await userEvent.keyboard("{Escape}");

    await menuDe("Oitavo");
    expect(screen.getByRole("menuitem", { name: "Nova subcategoria" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("menuitem", { name: "Nova subcategoria" })).toHaveAttribute("title", "A árvore já está no último nível (8).");
  });

  it("o cadastro aberto por novo/{id} já vem com a categoria escolhida, sem contar como alterado, e salva com ela como pai", async () => {
    api.criarCategoria.mockResolvedValue({ ok: true, registro: completa({ id: "novo", nome: "Camisola", parentId: "a" }) });
    render(
      <Provedores rota="estoque/categorias/novo/a">
        <CategoriasRotas />
      </Provedores>,
    );

    // Enquanto a árvore carrega, o campo não mostra o id; depois mostra o caminho da categoria de cima.
    expect(screen.getByRole("combobox")).toHaveValue("Carregando...");
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveValue("Feminino › Adulto"));
    expect(screen.queryByText("Não salvo")).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Nome"), "Camisola");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar categoria" }));

    await waitFor(() => expect(api.criarCategoria).toHaveBeenCalledOnce());
    expect(api.criarCategoria.mock.calls[0]?.[0]).toEqual({ nome: "Camisola", parentId: "a", versao: null });
  });
});

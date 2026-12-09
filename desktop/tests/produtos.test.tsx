// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import { avisarMudanca } from "@/shared/lib/mudancas";
import type { ProdutoCompleto } from "@/features/estoque/produtos/api";

const api = vi.hoisted(() => ({
  obterProduto: vi.fn(),
  criarProduto: vi.fn(),
  atualizarProduto: vi.fn(),
  alterarSituacaoDoProduto: vi.fn(),
  alterarSituacaoDoSku: vi.fn(),
  carregarProdutos: vi.fn(),
}));
const apoio = vi.hoisted(() => ({
  carregarMarcas: vi.fn(),
  carregarColecoes: vi.fn(),
  carregarComposicoes: vi.fn(),
  carregarGrades: vi.fn(),
  carregarSelos: vi.fn(),
  obterArvoreDeCategorias: vi.fn(),
}));

vi.mock("@/features/estoque/produtos/api", () => api);
vi.mock("@/features/estoque/marcas/api", async (original) => ({ ...(await original<object>()), carregarMarcas: apoio.carregarMarcas }));
vi.mock("@/features/estoque/colecoes/api", async (original) => ({ ...(await original<object>()), carregarColecoes: apoio.carregarColecoes }));
vi.mock("@/features/estoque/composicoes/api", async (original) => ({ ...(await original<object>()), carregarComposicoes: apoio.carregarComposicoes }));
vi.mock("@/features/estoque/selos/api", async (original) => ({ ...(await original<object>()), carregarSelos: apoio.carregarSelos }));
vi.mock("@/features/estoque/grades/api", async (original) => ({ ...(await original<object>()), carregarGrades: apoio.carregarGrades }));
vi.mock("@/features/estoque/categorias/api", async (original) => ({ ...(await original<object>()), obterArvoreDeCategorias: apoio.obterArvoreDeCategorias }));

const { ProdutoFormulario } = await import("@/features/estoque/produtos/ProdutoFormulario");
const { deProdutoParaValores, esquemaDeProduto, paraPedido, VALORES_EM_BRANCO } = await import("@/features/estoque/produtos/valores");

function completo(extra: Partial<ProdutoCompleto> = {}): ProdutoCompleto {
  return {
    id: "p1",
    referencia: "R001",
    nome: "Pijama longo",
    marcaId: "m1",
    marca: "Marca Um",
    categoriaId: null,
    categoria: null,
    colecaoId: null,
    colecao: null,
    composicaoId: null,
    composicao: null,
    fechado: false,
    gradeId: "g1",
    grade: "Adulto",
    precoVarejo: 89.9,
    precoAtacado: 59.9,
    precoPorTamanho: false,
    custo: null,
    ativo: true,
    skus: [
      { id: "s1", tamanhoId: "t1", tamanho: "P", saldo: 5 },
      { id: "s2", tamanhoId: "t2", tamanho: "M", saldo: 0 },
    ],
    imagens: [],
    selos: [],
    versao: 4,
    ...extra,
  };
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

const pagina = (itens: { id: string; nome: string; ativo: boolean }[]) => Promise.resolve({ itens, total: itens.length });

beforeEach(() => {
  for (const f of [...Object.values(api), ...Object.values(apoio)]) f.mockReset();
  apoio.carregarMarcas.mockImplementation(() => pagina([{ id: "m1", nome: "Marca Um", ativo: true }]));
  apoio.carregarColecoes.mockImplementation(() => pagina([]));
  apoio.carregarComposicoes.mockImplementation(() => pagina([{ id: "c1", nome: "100% algodão", ativo: true }]));
  apoio.carregarGrades.mockImplementation(() => pagina([{ id: "g1", nome: "Adulto", ativo: true }]));
  apoio.carregarSelos.mockImplementation(() => pagina([{ id: "b1", nome: "Brilha no escuro", ativo: true }]));
  apoio.obterArvoreDeCategorias.mockResolvedValue([]);
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

describe("valores do produto", () => {
  it("o pedido leva vazio como nulo, a flag de fechado e custo zerado como sem custo", () => {
    const pedido = paraPedido({ ...VALORES_EM_BRANCO, referencia: " R1 ", nome: " Pijama ", marcaId: "m1", gradeId: "g1", fechado: true, composicaoId: "c1", precoVarejo: 1000, precoAtacado: 800 }, null);

    expect(pedido).toEqual({
      referencia: "R1",
      nome: "Pijama",
      marcaId: "m1",
      categoriaId: null,
      colecaoId: null,
      composicaoId: "c1",
      fechado: true,
      gradeId: "g1",
      precoVarejo: 10,
      precoAtacado: 8,
      precoPorTamanho: false,
      precosDosTamanhos: null,
      custo: null,
      estoqueInicial: [],
      seloIds: [],
      versao: null,
    });
    // Os valores do formulário são centavos; o pedido vai em reais.
    expect(paraPedido({ ...VALORES_EM_BRANCO, custo: 350 }, 7).custo).toBe(3.5);
    expect(paraPedido(VALORES_EM_BRANCO, 7).versao).toBe(7);
  });

  it("o estoque inicial vai no pedido só no cadastro novo, só com quantidade, e a edição não o manda", () => {
    const valores = { ...VALORES_EM_BRANCO, estoqueInicial: { P: 5, M: 0, G: 12 } };

    expect(paraPedido(valores, null).estoqueInicial).toEqual([{ tamanho: "P", quantidade: 5 }, { tamanho: "G", quantidade: 12 }]);
    expect(paraPedido(valores, 7).estoqueInicial).toBeNull();
    // Cadastro sem estoque informado: lista vazia (o servidor não lança nada).
    expect(paraPedido(VALORES_EM_BRANCO, null).estoqueInicial).toEqual([]);
  });

  it("do registro para o formulário: nulo vira vazio e a flag de fechado segue como está", () => {
    const valores = deProdutoParaValores(completo({ fechado: true, composicaoId: "c1", composicao: "100% algodão", custo: 20 }));

    expect(valores).toMatchObject({ categoriaId: "", colecaoId: "", composicaoId: "c1", fechado: true, custo: 2000, precoVarejo: 8990 });
  });

  it("preço por tamanho: só vai no pedido ligado, e o tamanho em zero fica sem preço próprio", () => {
    const base = { ...VALORES_EM_BRANCO, nome: "Pijama", marcaId: "m1", gradeId: "g1", precosVarejoDosTamanhos: { P: 6000, M: 0 }, precosAtacadoDosTamanhos: { P: 0, M: 0 } };

    expect(paraPedido(base, null).precosDosTamanhos).toBeNull();
    expect(paraPedido({ ...base, precoPorTamanho: true }, null)).toMatchObject({
      precoPorTamanho: true,
      precosDosTamanhos: [{ tamanho: "P", precoVarejo: 60, precoAtacado: null }, { tamanho: "M", precoVarejo: null, precoAtacado: null }],
    });
  });

  it("a validação pede nome, marca e grade (referência é opcional), e não aceita preço negativo", () => {
    const valido = { ...VALORES_EM_BRANCO, referencia: "R1", nome: "Pijama", marcaId: "m1", gradeId: "g1" };
    expect(esquemaDeProduto.safeParse(valido).success).toBe(true);
    // A referência é opcional: em branco, o servidor cria a automática (REF-00001).
    expect(esquemaDeProduto.safeParse({ ...valido, referencia: " " }).success).toBe(true);
    expect(esquemaDeProduto.safeParse({ ...valido, referencia: "x".repeat(31) }).success).toBe(false);
    expect(esquemaDeProduto.safeParse({ ...valido, nome: "P" }).success).toBe(false);
    expect(esquemaDeProduto.safeParse({ ...valido, marcaId: "" }).success).toBe(false);
    expect(esquemaDeProduto.safeParse({ ...valido, gradeId: "" }).success).toBe(false);
    expect(esquemaDeProduto.safeParse({ ...valido, precoVarejo: -1 }).success).toBe(false);
  });
});

describe("cadastro de produto", () => {
  it("o novo pede marca e grade e não manda nada sem elas", async () => {
    render(
      <Provedores rota="estoque/produtos/novo">
        <ProdutoFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Referência"), "R9");
    await userEvent.type(screen.getByLabelText("Nome"), "Pijama curto");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar produto" }));

    expect(await screen.findByText("Escolha a marca.")).toBeInTheDocument();
    expect(screen.getByText("Escolha a grade.")).toBeInTheDocument();
    expect(api.criarProduto).not.toHaveBeenCalled();
  });

  it("a edição mostra os SKUs, trava a grade e salva com a versão carregada", async () => {
    api.obterProduto.mockResolvedValue({ registro: completo(), status: 200 });
    api.atualizarProduto.mockResolvedValue({ ok: true, registro: completo({ nome: "Pijama novo", versao: 5 }) });
    render(
      <Provedores rota="estoque/produtos/p1/editar">
        <ProdutoFormulario id="p1" editar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("R001")).toBeInTheDocument();
    expect(screen.getByLabelText("Grade")).toBeDisabled();
    expect(screen.getByText("A grade não muda depois de cadastrada.")).toBeInTheDocument();
    const skus = screen.getByRole("list", { name: "SKUs do produto" });
    expect(skus).toHaveTextContent("P");
    expect(skus).toHaveTextContent("M");

    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "Pijama novo");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(api.atualizarProduto).toHaveBeenCalledOnce());
    expect(api.atualizarProduto.mock.calls[0]?.[0]).toBe("p1");
    expect(api.atualizarProduto.mock.calls[0]?.[1]).toMatchObject({ nome: "Pijama novo", marcaId: "m1", gradeId: "g1", versao: 4 });
  });

  it("adiciona um selo pelo botão, e só então ele vai no pedido; dá para remover", async () => {
    api.obterProduto.mockResolvedValue({ registro: completo(), status: 200 });
    api.atualizarProduto.mockResolvedValue({ ok: true, registro: completo({ versao: 5 }) });
    render(
      <Provedores rota="estoque/produtos/p1/editar">
        <ProdutoFormulario id="p1" editar />
      </Provedores>,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Adicionar selo" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Brilha no escuro" }));
    expect(screen.getByRole("button", { name: "Remover selo Brilha no escuro" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(api.atualizarProduto).toHaveBeenCalledOnce());
    expect(api.atualizarProduto.mock.calls[0]?.[1]).toMatchObject({ seloIds: ["b1"] });
  });

  it("cada tamanho aparece com o saldo, em células iguais, e sem botão para inativar um tamanho", async () => {
    api.obterProduto.mockResolvedValue({ registro: completo({ skus: [{ id: "s1", tamanhoId: "t1", tamanho: "P", saldo: 5 }, { id: "s2", tamanhoId: "t2", tamanho: "TAMANHO-MUITO-LONGO-12", saldo: 0 }] }), status: 200 });
    render(
      <Provedores rota="estoque/produtos/p1/editar">
        <ProdutoFormulario id="p1" editar />
      </Provedores>,
    );

    await screen.findByDisplayValue("R001");
    const celulas = within(screen.getByRole("list", { name: "SKUs do produto" })).getAllByRole("listitem");
    expect(celulas).toHaveLength(2);
    // Mesmas classes de tamanho: o nome longo é cortado (e fica inteiro na dica), em vez de alargar a célula.
    expect(celulas[0]!.className).toBe(celulas[1]!.className);
    expect(screen.getByTitle("TAMANHO-MUITO-LONGO-12")).toHaveClass("truncate");
    expect(screen.getByLabelText("Saldo do tamanho P")).toHaveTextContent("5 un");
    expect(screen.queryByRole("button", { name: /Inativar|Reativar/ })).not.toBeInTheDocument();
  });

  it("com o preço por tamanho ligado, cada tamanho ganha campos de varejo e atacado embaixo", async () => {
    api.obterProduto.mockResolvedValue({ registro: completo({ precoPorTamanho: true, skus: [{ id: "s1", tamanhoId: "t1", tamanho: "P", saldo: 5, precoVarejo: 60, precoAtacado: null }, { id: "s2", tamanhoId: "t2", tamanho: "M", saldo: 0, precoVarejo: null, precoAtacado: null }] }), status: 200 });
    render(
      <Provedores rota="estoque/produtos/p1/editar">
        <ProdutoFormulario id="p1" editar />
      </Provedores>,
    );

    await screen.findByDisplayValue("R001");
    expect(screen.getByLabelText("Preço de varejo do tamanho P")).toHaveValue("R$ 60,00");
    expect(screen.getByLabelText("Preço de atacado do tamanho P")).toBeInTheDocument();
    expect(screen.getByLabelText("Preço de varejo do tamanho M")).toBeInTheDocument();
  });

  it("a modalidade é uma escolha entre Aberto e Fechado", async () => {
    api.obterProduto.mockResolvedValue({ registro: completo(), status: 200 });
    api.atualizarProduto.mockResolvedValue({ ok: true, registro: completo({ fechado: true, versao: 5 }) });
    render(
      <Provedores rota="estoque/produtos/p1/editar">
        <ProdutoFormulario id="p1" editar />
      </Provedores>,
    );
    await screen.findByDisplayValue("R001");

    expect(screen.getByRole("radio", { name: "Aberto" })).toBeChecked();

    await userEvent.click(screen.getByRole("radio", { name: "Fechado" }));
    expect(screen.getByRole("radio", { name: "Fechado" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(api.atualizarProduto).toHaveBeenCalledOnce());
    expect(api.atualizarProduto.mock.calls[0]?.[1]).toMatchObject({ fechado: true });
  });

  it("marca com asterisco o que é obrigatório sem mudar o nome do campo", async () => {
    render(
      <Provedores rota="estoque/produtos/novo">
        <ProdutoFormulario />
      </Provedores>,
    );

    for (const rotulo of ["Nome", "Marca", "Grade"]) expect(screen.getByText(rotulo, { selector: "label" })).toHaveClass("after:content-['*']");
    expect(screen.getByText("Coleção", { selector: "label" })).not.toHaveClass("after:content-['*']");
  });

  it("uma grade cadastrada em outra tela aparece no seletor de grade sem reabrir o produto", async () => {
    render(
      <Provedores rota="estoque/produtos/novo">
        <ProdutoFormulario />
      </Provedores>,
    );
    await waitFor(() => expect(apoio.carregarGrades).toHaveBeenCalledTimes(1));

    // Outra aba cadastrou a grade "Infantil": o produto, que já estava aberto, precisa saber.
    apoio.carregarGrades.mockImplementation(() => pagina([{ id: "g1", nome: "Adulto", ativo: true }, { id: "g2", nome: "Infantil", ativo: true }]));
    act(() => avisarMudanca("estoque/grades"));

    await waitFor(() => expect(apoio.carregarGrades).toHaveBeenCalledTimes(2));
    await userEvent.click(screen.getByLabelText("Grade"));
    expect(await screen.findByRole("option", { name: "Infantil" })).toBeInTheDocument();
  });

  it("na consulta os SKUs aparecem sem botões", async () => {
    api.obterProduto.mockResolvedValue({ registro: completo(), status: 200 });
    render(
      <Provedores rota="estoque/produtos/p1">
        <ProdutoFormulario id="p1" />
      </Provedores>,
    );

    await screen.findByDisplayValue("R001");
    expect(screen.getByRole("list", { name: "SKUs do produto" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Inativar" })).not.toBeInTheDocument();
  });

  it("um produto que aponta para marca desativada mostra o nome dela", async () => {
    apoio.carregarMarcas.mockImplementation(() => pagina([{ id: "m2", nome: "Outra", ativo: true }]));
    api.obterProduto.mockResolvedValue({ registro: completo(), status: 200 });
    render(
      <Provedores rota="estoque/produtos/p1">
        <ProdutoFormulario id="p1" />
      </Provedores>,
    );

    await screen.findByDisplayValue("R001");
    expect(screen.getByLabelText("Marca")).toHaveValue("Marca Um");
  });
});

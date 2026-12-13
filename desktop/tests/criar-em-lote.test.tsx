// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MODULOS, tituloDaRota } from "@/app/modulos";
import { ToastProvider } from "@/shared/ui/Toasts";
import { montarModelo } from "@/features/estoque/lote/modelo";
import { colar, colunasDoModelo, lerColagem, linhasEmPlanilha, substituirValor, tamanhosDaLinha } from "@/features/estoque/lote/valores";
import { distribuir } from "@/features/estoque/lote/fotos";

const api = vi.hoisted(() => ({ lerPlanilha: vi.fn(), enviarLinhas: vi.fn(), carregarOpcoes: vi.fn() }));
vi.mock("@/features/estoque/lote/api", () => api);
const produtos = vi.hoisted(() => ({ adicionarImagem: vi.fn() }));
vi.mock("@/features/estoque/produtos/api", async (original) => ({ ...(await original<typeof import("@/features/estoque/produtos/api")>()), ...produtos }));
vi.mock("@/shared/lib/imagem", async (original) => ({ ...(await original<typeof import("@/shared/lib/imagem")>()), reduzirFoto: async (f: Blob) => f, paraBase64: async () => "Zm90bw==" }));

const { CriarEmLote } = await import("@/features/estoque/lote/CriarEmLote");

const coluna = (nome: string, rotulo: string, extra: Record<string, unknown> = {}) => ({ nome, rotulo, regra: `Regra de ${nome}.`, tipo: "texto", obrigatoria: false, porTamanho: false, cadastro: null, varios: false, criavel: false, ...extra });
const colunas = [
  coluna("nome", "Nome", { obrigatoria: true }),
  coluna("marca", "Marca", { cadastro: "marca", criavel: true }),
  coluna("categoria", "Categoria", { cadastro: "categoria", criavel: true }),
  coluna("colecao", "Coleção", { cadastro: "colecao", criavel: true }),
  coluna("grade", "Grade", { cadastro: "grade" }),
  coluna("preco_varejo", "Varejo", { tipo: "decimal" }),
  coluna("selos", "Selos", { cadastro: "selo", criavel: true, varios: true }),
  coluna("estoque", "Estoque", { tipo: "inteiro", porTamanho: true }),
];
const opcoes = {
  colunas,
  grades: [{ nome: "Adulto", tamanhos: ["P", "Único"], chaves: ["p", "unico"] }],
  cadastros: { marca: ["Alfa", "Beta"], categoria: ["Adulto", "Adulto>Inverno"], colecao: ["Inverno 2027"], grade: ["Adulto"], selos: ["Novo"] },
  tamanhos: ["p", "unico"],
};

const linha = (numero: number, mudancas: Record<string, string> = {}): { linha: number; valores: Record<string, string> } => ({
  linha: numero,
  valores: { nome: `Pijama ${numero}`, marca: "Alfa", categoria: "", colecao: "Inverno 27", grade: "Adulto", preco_varejo: "89,90", selos: "", estoque_p: "1", ...mudancas },
});

const nada: { coluna: string; quantidade: number }[] = [];
const limpo = (linhas: number) => ({ linhas, importados: linhas, aplicada: false, criados: nada, erros: [], avisos: [], novos: [], produtos: [] });
const abrir = () =>
  render(
    <ToastProvider>
      <CriarEmLote />
    </ToastProvider>,
  );

/** Abre a tela e traz as linhas por uma planilha. */
async function comPlanilha(linhas: ReturnType<typeof linha>[]) {
  api.lerPlanilha.mockResolvedValue({ ok: true, valor: linhas });
  abrir();
  await userEvent.click(screen.getByRole("button", { name: "Importar planilha" }));
  await userEvent.upload(screen.getByLabelText("Planilha de produtos"), new File(["x"], "produtos.csv", { type: "text/csv" }));
  await screen.findByLabelText("Nome, linha 1");
  await waitFor(() => expect(screen.getByLabelText("Nome, linha 1")).not.toHaveValue(""));
}

const criar = (n: number) => screen.getByRole("button", { name: n === 0 ? "Criar produtos" : n === 1 ? "Criar 1 produto" : `Criar ${n} produtos` });
/** Conferidas as `n` linhas e o botão solto. */
const liberado = (n: number) =>
  waitFor(
    () => {
      expect(enviadas()).toHaveLength(n);
      expect(criar(n)).not.toHaveAttribute("aria-disabled", "true");
    },
    { timeout: 3000 },
  );
const enviadas = () => (api.enviarLinhas.mock.lastCall?.[0] ?? []) as ReturnType<typeof linha>[];
const foto = (nome: string) => new File(["x"], nome, { type: "image/jpeg" });

beforeEach(() => {
  api.lerPlanilha.mockReset();
  api.enviarLinhas.mockReset().mockImplementation(async (l: unknown[]) => ({ ok: true, valor: limpo(l.length) }));
  api.carregarOpcoes.mockReset().mockResolvedValue({ ok: true, valor: opcoes });
  produtos.adicionarImagem.mockReset().mockResolvedValue({ produto: {} });
  URL.createObjectURL = vi.fn(() => "blob:foto");
  URL.revokeObjectURL = vi.fn();
});

describe("valores do lote", () => {
  it("o modelo tem as colunas fixas e uma por tamanho de cada campo por tamanho", () => {
    expect(colunasDoModelo(opcoes).map((c) => c.id)).toEqual(["nome", "marca", "categoria", "colecao", "grade", "preco_varejo", "selos", "estoque_p", "estoque_unico"]);
  });

  it("o modelo em Excel leva o cabeçalho, as listas e as regras", () => {
    const texto = new TextDecoder().decode(montarModelo(opcoes));

    for (const trecho of ["estoque_unico", "<dataValidations", "Instruções", "Inverno 2027", "Regra de selos.", "estoque_&lt;tamanho&gt;"]) expect(texto).toContain(trecho);
  });

  it("trocar um nome vale para todas as linhas, também num caminho de subcategoria e num item de uma lista", () => {
    const linhas = [linha(2, { categoria: "Adulto > Invrno", selos: "Novo; Brilha" }), linha(3, { categoria: "adulto>invrno" })];

    const categorias = substituirValor(linhas, colunas[2]!, "Adulto>Invrno", "Adulto>Inverno");
    expect(categorias.map((l) => l.valores?.categoria)).toEqual(["Adulto>Inverno", "Adulto>Inverno"]);
    expect(substituirValor(linhas, colunas[6]!, "brilha", "Novo 2")[0]!.valores?.selos).toBe("Novo; Novo 2");

    const [cabecalho, primeira] = linhasEmPlanilha(colunas, categorias);
    expect(cabecalho).toContain("estoque_p");
    expect(primeira![cabecalho!.indexOf("preco_varejo")]).toBe("89,90");
  });

  it("o bloco colado do Excel se espalha para a direita e para baixo, criando linhas", () => {
    expect(lerColagem("um nome só")).toBeNull();

    const novas = colar([{ linha: 1, valores: {} }], 1, ["nome", "marca"], "nome", lerColagem("A\tAlfa\r\nB\tBeta\r\n")!);

    expect(novas.map((l) => l.valores)).toEqual([{ nome: "A", marca: "Alfa" }, { nome: "B", marca: "Beta" }]);
  });

  it("os tamanhos da linha são os da grade e os preenchidos fora dela", () => {
    expect(tamanhosDaLinha(linha(1, { estoque_gg: "2" }), opcoes).map((t) => t.nome)).toEqual(["P", "Único", "GG"]);
  });

  it("casa as fotos pela referência ou pelo nome, na ordem do sufixo, e devolve o que sobra", () => {
    const { porLinha, sobras } = distribuir(["PJ-001_2.jpg", "pj-001.jpg", "Pijama Único (2).png", "PJ-9.jpg", "repetido.jpg"], (n) => n, [
      { linha: 1, referencia: "PJ-001", nome: "Repetido" },
      { linha: 2, referencia: "", nome: "Pijama Unico" },
      { linha: 3, referencia: "", nome: "repetido" },
    ]);

    expect(porLinha.get(1)).toEqual(["pj-001.jpg", "PJ-001_2.jpg"]);
    expect(porLinha.get(2)).toEqual(["Pijama Único (2).png"]);
    expect(sobras).toEqual(["PJ-9.jpg", "repetido.jpg"]);
  });

  it("aparece no menu do Estoque, nas operações", () => {
    const estoque = MODULOS.find((m) => m.id === "estoque")!;
    expect(estoque.frentes?.operacoes?.map((i) => i.id)).toContain("estoque/criar-produtos-em-lote");
    expect(tituloDaRota("estoque/criar-produtos-em-lote")).toBe("Criar produtos em lote");
  });
});

describe("tela de criação em lote", () => {
  it("começa com uma linha em branco, que não é conferida; clicar em Criar só a marca e avisa", async () => {
    abrir();
    expect(await screen.findByLabelText("Nome, linha 1")).toHaveValue("");

    await userEvent.click(criar(0));

    expect(screen.getByLabelText("Nome, linha 1")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Preencha os campos obrigatórios marcados na grade.")).toBeInTheDocument();
    expect(api.enviarLinhas).not.toHaveBeenCalled();
  });

  it("digitando, confere só as linhas preenchidas, cria e mostra o resultado", async () => {
    api.enviarLinhas.mockImplementation(async (_l, apenasValidar: boolean) => ({ ok: true, valor: apenasValidar ? limpo(1) : { ...limpo(1), aplicada: true, criados: [{ coluna: "colecao", quantidade: 1 }] } }));
    abrir();

    await userEvent.type(await screen.findByLabelText("Nome, linha 1"), "Pijama");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar linha" }));
    await liberado(1);
    await userEvent.click(criar(1));

    expect(await screen.findByText("Produtos criados.")).toBeInTheDocument();
    expect(enviadas()).toEqual([{ linha: 1, valores: { nome: "Pijama" } }]);
    expect(api.enviarLinhas).toHaveBeenLastCalledWith(expect.any(Array), false, true);
    expect(screen.getByLabelText("Resultado")).toHaveTextContent("Coleção (novos)1");
  });

  it("escolhe o cadastro na lista da própria célula", async () => {
    abrir();
    await userEvent.click(await screen.findByRole("combobox", { name: "Marca, linha 1" }));

    await userEvent.click(screen.getByRole("option", { name: "Beta" }));

    expect(screen.getByRole("combobox", { name: "Marca, linha 1" })).toHaveValue("Beta");
  });

  it("mostra o erro na célula, aplica a sugestão, confere de novo e libera", async () => {
    api.enviarLinhas.mockResolvedValueOnce({ ok: true, valor: { ...limpo(2), erros: [{ linha: 2, coluna: "grade", mensagem: "A grade Adlto não existe.", sugestao: "Adulto" }] } });
    await comPlanilha([linha(2), linha(3, { grade: "Adlto" })]);

    expect(await screen.findByText("A grade Adlto não existe.", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Grade, linha 2" })).toHaveAttribute("aria-invalid", "true");
    expect(criar(2)).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(screen.getByRole("button", { name: "Usar “Adulto”" }));

    await liberado(2);
    expect(enviadas()[1]!.valores?.grade).toBe("Adulto");
  });

  it("não cobra os obrigatórios enquanto a linha é preenchida: só ao tentar criar", async () => {
    api.enviarLinhas.mockImplementation(async (l: unknown[]) => ({ ok: true, valor: { ...limpo(l.length), erros: [{ linha: 1, coluna: "nome", mensagem: "Preencha a coluna nome." }] } }));
    abrir();
    await userEvent.click(await screen.findByRole("combobox", { name: "Marca, linha 1" }));
    await userEvent.click(screen.getByRole("option", { name: "Beta" }));

    expect(await screen.findByText("Falta preencher os campos com * em 1 linha.")).toBeInTheDocument();
    await waitFor(() => expect(api.enviarLinhas).toHaveBeenCalled(), { timeout: 3000 });
    expect(screen.queryByText("Preencha a coluna nome.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nome, linha 1")).not.toHaveAttribute("aria-invalid");

    await userEvent.click(criar(1));

    expect(screen.getByLabelText("Nome, linha 1")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Preencha os campos obrigatórios marcados na grade.")).toBeInTheDocument();
    expect(screen.queryByText(/Falta preencher/)).not.toBeInTheDocument();
    expect(api.enviarLinhas).not.toHaveBeenCalledWith(expect.anything(), false, expect.anything());
  });

  it("o detalhe da linha traz estoque por tamanho da grade", async () => {
    await comPlanilha([linha(2)]);

    await userEvent.click(screen.getByRole("button", { name: "Tamanhos e fotos, linha 1" }));
    await userEvent.type(screen.getByLabelText("Estoque Único, linha 1"), "4");

    await waitFor(() => expect(enviadas()[0]!.valores).toMatchObject({ estoque_p: "1", estoque_unico: "4" }), { timeout: 3000 });
  });

  it("o cadastro novo pode ser trocado pelo parecido em todas as linhas", async () => {
    api.enviarLinhas.mockImplementation(async (l: unknown[]) => ({ ok: true, valor: { ...limpo(l.length), novos: [{ coluna: "colecao", nome: "Inverno 27", produtos: 2, parecido: "Inverno 2027" }] } }));
    await comPlanilha([linha(2), linha(3)]);

    const painel = await screen.findByRole("region", { name: "Cadastros novos" }, { timeout: 3000 });
    await userEvent.click(within(painel).getByRole("button", { name: "Usar “Inverno 2027”" }));

    await waitFor(() => expect(enviadas().map((l) => l.valores?.colecao)).toEqual(["Inverno 2027", "Inverno 2027"]), { timeout: 3000 });
  });

  it("aplica um valor, duplica sem a referência e exclui as linhas marcadas", async () => {
    await comPlanilha([linha(2, { referencia: "PJ-1" }), linha(3)]);

    await userEvent.click(screen.getByLabelText("Marcar linha 1"));
    const barra = screen.getByRole("group", { name: "Linhas marcadas" });
    await userEvent.type(within(barra).getByLabelText("Novo valor"), "Beta");
    await userEvent.click(within(barra).getByRole("button", { name: "Aplicar" }));
    expect(screen.getByRole("combobox", { name: "Marca, linha 1" })).toHaveValue("Beta");
    expect(screen.getByRole("combobox", { name: "Marca, linha 2" })).toHaveValue("Alfa");

    await userEvent.click(within(barra).getByRole("button", { name: "Duplicar" }));
    expect(screen.getByLabelText("Nome, linha 3")).toHaveValue("Pijama 2");
    await liberado(3);
    expect(enviadas()[2]!.valores?.referencia).toBe("");

    await userEvent.click(screen.getByLabelText("Marcar linha 3"));
    await userEvent.click(within(screen.getByRole("group", { name: "Linhas marcadas" })).getByRole("button", { name: "Excluir" }));
    expect(screen.queryByLabelText("Nome, linha 3")).not.toBeInTheDocument();
    await liberado(2);
  });

  it("sem criar cadastros, a opção vai para a conferência", async () => {
    await comPlanilha([linha(2)]);
    await liberado(1);

    await userEvent.click(screen.getByLabelText("Criar marca, categoria, coleção, composição e selo que não existirem"));

    await waitFor(() => expect(api.enviarLinhas).toHaveBeenLastCalledWith(expect.any(Array), true, false), { timeout: 3000 });
  });

  it("envia as fotos aos produtos criados, a primeira antes, e conta as que falharam", async () => {
    api.enviarLinhas.mockImplementation(async (_l, apenasValidar: boolean) => ({ ok: true, valor: apenasValidar ? limpo(1) : { ...limpo(1), aplicada: true, produtos: [{ linha: 1, id: "p1" }] } }));
    produtos.adicionarImagem.mockResolvedValueOnce({ produto: {} }).mockResolvedValueOnce({ erro: "Foto grande demais." });
    abrir();
    await userEvent.type(await screen.findByLabelText("Nome, linha 1"), "Pijama");

    await userEvent.upload(screen.getByLabelText("Adicionar fotos, linha 1"), [foto("a.jpg"), foto("b.jpg")]);
    await liberado(1);
    await userEvent.click(criar(1));

    expect(await screen.findByText("Pijama: b.jpg (Foto grande demais.)")).toBeInTheDocument();
    expect(produtos.adicionarImagem).toHaveBeenCalledTimes(2);
    expect(produtos.adicionarImagem).toHaveBeenCalledWith("p1", "Zm90bw==");
    expect(screen.getByLabelText("Resultado")).toHaveTextContent("Fotos1");
  });

  it("várias fotos de uma vez vão para o produto pelo nome do arquivo, e o que sobra é avisado", async () => {
    await comPlanilha([linha(2, { referencia: "PJ-1" })]);

    await userEvent.click(screen.getByRole("button", { name: "Várias fotos" }));
    await userEvent.upload(screen.getByLabelText("Fotos dos produtos"), [foto("PJ-1.jpg"), foto("outra.jpg")]);

    expect(await screen.findByRole("button", { name: "Ver 1 foto, linha 1" })).toBeInTheDocument();
    expect(screen.getByText(/1 foto não casou/)).toHaveTextContent("outra.jpg");
  });

  it("o motivo de o servidor não aceitar o arquivo aparece como aviso", async () => {
    api.lerPlanilha.mockResolvedValue({ ok: false, erro: "Faltam colunas no cabeçalho: grade." });
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Importar planilha" }));

    await userEvent.upload(screen.getByLabelText("Planilha de produtos"), new File(["x"], "produtos.csv", { type: "text/csv" }));

    expect(await screen.findByText("Faltam colunas no cabeçalho: grade.")).toBeInTheDocument();
  });

  it("recusa na hora o arquivo maior que 5 MB", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Importar planilha" }));

    await userEvent.upload(screen.getByLabelText("Planilha de produtos"), new File([new Uint8Array(5 * 1024 * 1024 + 1)], "grande.csv"));

    expect(await screen.findByText("O arquivo passa de 5 MB.")).toBeInTheDocument();
    expect(api.lerPlanilha).not.toHaveBeenCalled();
  });
});

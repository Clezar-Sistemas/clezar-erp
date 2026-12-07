// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MODULOS, tituloDaRota } from "@/app/modulos";
import { ToastProvider } from "@/shared/ui/Toasts";
import { linhasComErro, modeloDeImportacao, paraBase64, relatorioDeErrosEmCsv } from "@/features/estoque/importacao/valores";

const api = vi.hoisted(() => ({ enviarPlanilha: vi.fn() }));
vi.mock("@/features/estoque/importacao/api", () => api);

const { ImportarProdutos } = await import("@/features/estoque/importacao/ImportarProdutos");

const criados = { marcas: 1, categorias: 0, colecoes: 0, composicoes: 0 };
const limpo = { linhas: 3, importados: 3, aplicada: false, criados, erros: [] };
const comErros = {
  linhas: 3,
  importados: 1,
  aplicada: false,
  criados: { marcas: 0, categorias: 0, colecoes: 0, composicoes: 0 },
  erros: [
    { linha: 3, coluna: "referencia", mensagem: "A referência PJ-1 já existe." },
    { linha: 3, coluna: "preco_varejo", mensagem: "O valor deve ser de 0 a 999.999,99, com até 2 casas." },
    { linha: 4, coluna: "grade", mensagem: "A grade X não existe: cadastre a grade antes de importar." },
  ],
};

function tela() {
  return render(
    <ToastProvider>
      <ImportarProdutos />
    </ToastProvider>,
  );
}

async function escolher(nome = "produtos.csv") {
  await userEvent.upload(screen.getByLabelText("Planilha de produtos"), new File(["nome;marca\nA;B\n"], nome, { type: "text/csv" }));
}

beforeEach(() => {
  api.enviarPlanilha.mockReset();
});

describe("valores da importação", () => {
  it("o modelo tem o cabeçalho com uma coluna de estoque por tamanho e uma linha de exemplo, com BOM e ponto e vírgula", () => {
    const modelo = modeloDeImportacao(["P", "M", "GG"]);

    expect(modelo.startsWith("﻿")).toBe(true);
    const [cabecalho, exemplo] = modelo.replace("﻿", "").split("\n");
    expect(cabecalho).toBe("referencia;nome;marca;categoria;colecao;composicao;fechado;grade;preco_varejo;preco_atacado;custo;estoque_p;estoque_m;estoque_gg");
    expect(exemplo!.split(";")).toHaveLength(cabecalho!.split(";").length);
  });

  it("o relatório de erros vira CSV com linha, coluna e problema, protegendo aspas e ponto e vírgula", () => {
    const csv = relatorioDeErrosEmCsv([
      { linha: 3, coluna: "nome", mensagem: 'Nome "feio"; repetido' },
      { linha: 0, coluna: null, mensagem: "Arquivo vazio" },
    ]);

    expect(csv).toBe('﻿linha;coluna;problema\n3;nome;"Nome ""feio""; repetido"\narquivo;;Arquivo vazio\n');
  });

  it("converte arquivos grandes para base64 e conta as linhas com problema sem contar o erro de arquivo", () => {
    expect(paraBase64(new Uint8Array(100_000).fill(65))).toHaveLength(Math.ceil(100_000 / 3) * 4);
    expect(paraBase64(new TextEncoder().encode("oi"))).toBe("b2k=");
    expect(linhasComErro([{ linha: 3 }, { linha: 3 }, { linha: 4 }, { linha: 0 }])).toBe(2);
  });

  it("aparece no menu do Estoque, nas operações", () => {
    const estoque = MODULOS.find((m) => m.id === "estoque")!;
    expect(estoque.frentes?.operacoes?.map((i) => i.id)).toContain("estoque/importar-produtos");
    expect(tituloDaRota("estoque/importar-produtos")).toBe("Importar produtos");
  });
});

describe("tela de importação", () => {
  it("só libera conferir com o arquivo escolhido e importar só depois de uma conferência limpa", async () => {
    api.enviarPlanilha.mockResolvedValueOnce({ ok: true, resultado: limpo }).mockResolvedValueOnce({ ok: true, resultado: { ...limpo, aplicada: true } });
    tela();

    expect(screen.getByRole("button", { name: "Conferir" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Importar" })).toHaveAttribute("aria-disabled", "true");

    await escolher();
    expect(screen.getByRole("button", { name: "Importar" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("button", { name: "Conferir" }));

    await waitFor(() => expect(api.enviarPlanilha).toHaveBeenCalledWith("produtos.csv", expect.any(String), true));
    expect(await screen.findByText("Nenhum problema.", { exact: false })).toBeInTheDocument();
    const importar = await screen.findByRole("button", { name: "Importar 3 produtos" });
    expect(importar).not.toHaveAttribute("aria-disabled", "true");

    await userEvent.click(importar);
    await waitFor(() => expect(api.enviarPlanilha).toHaveBeenLastCalledWith("produtos.csv", expect.any(String), false));
    expect(await screen.findByText(/Importação concluída/)).toBeInTheDocument();
    expect(screen.getByText(/Foram criadas: 1 marca/)).toBeInTheDocument();
  });

  it("com problemas mostra linha, coluna e motivo, não deixa importar e oferece baixar a lista", async () => {
    api.enviarPlanilha.mockResolvedValue({ ok: true, resultado: comErros });
    tela();

    await escolher();
    await userEvent.click(screen.getByRole("button", { name: "Conferir" }));

    expect(await screen.findByText("A referência PJ-1 já existe.")).toBeInTheDocument();
    expect(screen.getByText("preco_varejo")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Nada foi gravado: há 3 problemas");
    expect(screen.getByLabelText("Resultado")).toHaveTextContent("Linhas com problema");
    const importar = screen.getByRole("button", { name: "Importar" });
    expect(importar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(importar);
    expect(api.enviarPlanilha).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Baixar a lista de problemas" })).toBeInTheDocument();
  });

  it("o motivo de o servidor nem aceitar o arquivo aparece como aviso", async () => {
    api.enviarPlanilha.mockResolvedValue({ ok: false, erro: "Faltam colunas no cabeçalho: grade." });
    tela();

    await escolher();
    await userEvent.click(screen.getByRole("button", { name: "Conferir" }));

    expect(await screen.findByText("Faltam colunas no cabeçalho: grade.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Resultado")).not.toBeInTheDocument();
  });

  it("trocar o arquivo apaga a conferência: é preciso conferir de novo", async () => {
    api.enviarPlanilha.mockResolvedValue({ ok: true, resultado: limpo });
    tela();
    await escolher();
    await userEvent.click(screen.getByRole("button", { name: "Conferir" }));
    await screen.findByRole("button", { name: "Importar 3 produtos" });

    await escolher("outro.csv");

    expect(screen.queryByLabelText("Resultado")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Importar" })).toHaveAttribute("aria-disabled", "true");
  });

  it("recusa na hora o arquivo maior que 5 MB", async () => {
    tela();

    await userEvent.upload(screen.getByLabelText("Planilha de produtos"), new File([new Uint8Array(5 * 1024 * 1024 + 1)], "grande.csv"));

    expect(await screen.findByText("O arquivo passa de 5 MB.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conferir" })).toHaveAttribute("aria-disabled", "true");
  });
});

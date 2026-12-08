// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NavegacaoProvider } from "@/app/navegacao";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({ obterModelo: vi.fn(), criarModelo: vi.fn(), enviarImagemDoModelo: vi.fn(), obterImagensDoModelo: vi.fn() }));
vi.mock("@/features/estoque/catalogo/api", () => api);
const baixar = vi.hoisted(() => vi.fn());
vi.mock("@/shared/lib/baixar", () => ({ baixar }));

const { chavesDasImagens, escreverArquivo, lerArquivo } = await import("@/features/estoque/catalogo/arquivo/formato");
const { guiaParaIa } = await import("@/features/estoque/catalogo/arquivo/guiaParaIa");
const { exportarModelo, importarModelo } = await import("@/features/estoque/catalogo/arquivo/transferencia");
const { BotoesDeArquivo } = await import("@/features/estoque/catalogo/arquivo/BotoesDeArquivo");
const { MODELO_PADRAO } = await import("@/features/estoque/catalogo/modeloPadrao");

const comImagem = {
  ...MODELO_PADRAO,
  paginas: [{ ...MODELO_PADRAO.paginas[0]!, elementos: [{ id: "a", tipo: "imagem" as const, origem: "arquivo" as const, imagemChave: "empresa-a/x.png", x: 0, y: 0, largura: 10, altura: 10 }] }],
};

const ler = (texto: string) => {
  const lido = lerArquivo(texto, "Sem nome");
  if (!lido.ok) throw new Error(lido.erros.join("; "));
  return lido.arquivo;
};

beforeEach(() => vi.resetAllMocks());

describe("arquivo de modelo", () => {
  it("o que foi exportado volta igual", () => {
    const arquivo = ler(escreverArquivo({ nome: "Varejo", documento: MODELO_PADRAO, imagens: {} }));

    expect(arquivo.nome).toBe("Varejo");
    expect(JSON.parse(JSON.stringify(arquivo.documento))).toEqual(JSON.parse(JSON.stringify(MODELO_PADRAO)));
  });

  it("o exemplo do guia para a IA é importável, sem as imagens da empresa", () => {
    const guia = guiaParaIa("Varejo", comImagem);

    expect(guia).toContain("{produto.preco}");
    expect(guia).not.toContain("empresa-a/");
    expect(ler(guia).documento.paginas[0]!.elementos[0]!.tipo).toBe("imagem");
  });

  it("aceita a resposta de uma IA com texto em volta, completando ids, nomes e a área", () => {
    const resposta = 'Aqui está:\n```json\n{"paginas":[{"tipo":"produtos","elementos":[{"tipo":"texto","x":1,"y":2,"largura":30,"altura":5,"fonte":"Georgia"}]}]}\n```\nBom proveito!';

    const { nome, documento } = ler(resposta);

    expect(nome).toBe("Sem nome");
    expect(documento.paginas[0]).toMatchObject({ nome: "Página 1", fundo: "#ffffff", area: { colunas: 2 } });
    expect(documento.paginas[0]!.elementos[0]!.id).toBeTruthy();
    expect(documento.paginas[0]!.elementos[0]!.fonte).toContain("Georgia");
    expect(documento.cartao.elementos.length).toBeGreaterThan(0);
  });

  it("recusa dizendo onde está o problema", () => {
    const lido = lerArquivo('{"paginas":[{"tipo":"fixa","elementos":[{"tipo":"video","x":1,"y":2,"largura":3,"altura":4,"cor":"azul"}]}]}', "x");

    expect(lido.ok).toBe(false);
    if (lido.ok) return;
    expect(lido.erros.join("\n")).toContain("página 1, elemento 1, tipo:");
    expect(lido.erros.join("\n")).toContain('página 1, elemento 1, cor: use "#rrggbb"');
    expect(lerArquivo("não sei fazer isso", "x").ok).toBe(false);
  });
});

describe("levar o modelo a outra empresa", () => {
  it("exporta com os arquivos das imagens", async () => {
    api.obterModelo.mockResolvedValue({ registro: { nome: "Varejo/2026", documento: comImagem }, status: 200 });
    api.obterImagensDoModelo.mockResolvedValue({ "empresa-a/x.png": "AAAA" });

    expect(await exportarModelo("1")).toBe(true);

    const [nome, texto] = baixar.mock.calls[0]!;
    expect(nome).toBe("Varejo 2026.modelo.json");
    expect(ler(texto as string).imagens).toEqual({ "empresa-a/x.png": "AAAA" });
  });

  it("envia as imagens, troca as chaves e numera o nome repetido", async () => {
    api.enviarImagemDoModelo.mockResolvedValue({ chave: "empresa-b/y.png", url: "u" });
    api.criarModelo.mockResolvedValueOnce({ ok: false, campos: { nome: "Já existe." } }).mockResolvedValueOnce({ ok: true, registro: { id: "novo" } });

    const resultado = await importarModelo({ nome: "Varejo", documento: comImagem, imagens: { "empresa-a/x.png": "AAAA" } });

    expect(resultado).toEqual({ ok: true, id: "novo", nome: "Varejo (2)", semImagem: 0 });
    expect(chavesDasImagens(api.criarModelo.mock.calls[1]![0].documento)).toEqual(["empresa-b/y.png"]);
  });

  it("imagem que não veio no arquivo é contada e sai do desenho", async () => {
    api.criarModelo.mockResolvedValue({ ok: true, registro: { id: "novo" } });

    expect(await importarModelo({ nome: "Varejo", documento: comImagem, imagens: {} })).toMatchObject({ ok: true, semImagem: 1 });
    expect(chavesDasImagens(api.criarModelo.mock.calls[0]![0].documento)).toEqual([]);
  });
});

describe("botões da lista", () => {
  const montar = () =>
    render(
      <ToastProvider>
        <ConfirmacaoProvider>
          <NavegacaoProvider inicial="empresa/modelos-de-catalogo">
            <BotoesDeArquivo />
          </NavegacaoProvider>
        </ConfirmacaoProvider>
      </ToastProvider>,
    );

  it("importa o arquivo escolhido e avisa", async () => {
    api.criarModelo.mockResolvedValue({ ok: true, registro: { id: "novo" } });
    montar();

    await userEvent.upload(screen.getByLabelText("Arquivo de modelo"), new File([escreverArquivo({ nome: "Varejo", documento: MODELO_PADRAO, imagens: {} })], "v.modelo.json", { type: "application/json" }));

    expect(await screen.findByText("Varejo importado.")).toBeTruthy();
  });

  it("arquivo com problema não cria nada e oferece a lista", async () => {
    montar();

    await userEvent.upload(screen.getByLabelText("Arquivo de modelo"), new File(['{"paginas":[]}'], "ruim.json", { type: "application/json" }));
    await userEvent.click(await screen.findByRole("button", { name: "Baixar a lista" }));

    await waitFor(() => expect(baixar).toHaveBeenCalledWith("problemas-do-modelo.txt", expect.stringContaining("paginas: o mínimo é 1"), "text/plain"));
    expect(api.criarModelo).not.toHaveBeenCalled();
  });

  it("pede à IA com o modelo que já vem pronto", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: "Pedir à IA" }));

    await waitFor(() => expect(baixar).toHaveBeenCalledWith("Pedir à IA - Meu catálogo.md", expect.stringContaining("## O que eu quero"), "text/markdown"));
  });
});

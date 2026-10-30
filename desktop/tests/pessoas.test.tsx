// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "../src/renderer/src/components/Confirmacao";
import { ToastProvider } from "../src/renderer/src/components/Toasts";
import { AtalhosProvider } from "../src/renderer/src/lib/atalhos";
import { NavegacaoProvider } from "../src/renderer/src/lib/navegacao";
import type { PessoaCompleta } from "../src/renderer/src/pessoas/cadastro";

const revendedores = vi.hoisted(() => ({
  obterRevendedor: vi.fn(),
  criarRevendedor: vi.fn(),
  atualizarRevendedor: vi.fn(),
  alterarSituacaoDoRevendedor: vi.fn(),
  carregarRevendedores: vi.fn(),
}));
const fornecedores = vi.hoisted(() => ({
  obterFornecedor: vi.fn(),
  criarFornecedor: vi.fn(),
  atualizarFornecedor: vi.fn(),
  alterarSituacaoDoFornecedor: vi.fn(),
  carregarFornecedores: vi.fn(),
}));

vi.mock("../src/renderer/src/revendedores/api", () => revendedores);
vi.mock("../src/renderer/src/fornecedores/api", () => fornecedores);

const { PessoaFormulario } = await import("../src/renderer/src/pessoas/PessoaFormulario");
const { CADASTRO_DE_REVENDEDORES } = await import("../src/renderer/src/revendedores/cadastro");
const { CADASTRO_DE_FORNECEDORES } = await import("../src/renderer/src/fornecedores/cadastro");

function completo(extra: Partial<PessoaCompleta> = {}): PessoaCompleta {
  return {
    id: "p1", nome: "Maria Exemplo", documento: "52998224725", telefone: "41999998888", email: null, cep: null, logradouro: null, numero: null,
    complemento: null, bairro: null, cidade: null, uf: null, latitude: null, longitude: null, observacao: null, ativo: true, versao: 3, ...extra,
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

beforeEach(() => {
  for (const f of [...Object.values(revendedores), ...Object.values(fornecedores)]) f.mockReset();
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

// Revendedor e fornecedor usam a mesma tela de pessoa (a de cliente é coberta em clientes.test.tsx): aqui cada um prova que
// usa os próprios textos e a própria API, e que não tem a chave de revendedora.
describe.each([
  { nome: "revendedor", cadastro: CADASTRO_DE_REVENDEDORES, rota: "fichas/revendedores", api: revendedores, obter: "obterRevendedor", criar: "criarRevendedor", atualizar: "atualizarRevendedor", aviso: "Revendedor desativado: não aparece nas buscas de ficha." },
  { nome: "fornecedor", cadastro: CADASTRO_DE_FORNECEDORES, rota: "compras/fornecedores", api: fornecedores, obter: "obterFornecedor", criar: "criarFornecedor", atualizar: "atualizarFornecedor", aviso: "Fornecedor desativado: não aparece nas buscas de compra." },
])("cadastro de $nome", ({ nome, cadastro, rota, api, obter, criar, atualizar, aviso }) => {
  const fn = (nomeDaFuncao: string) => (api as Record<string, ReturnType<typeof vi.fn>>)[nomeDaFuncao]!;

  it("o cadastro novo usa os textos e a API deste cadastro", async () => {
    fn(criar).mockResolvedValue({ ok: true, registro: completo() });
    render(
      <Provedores rota={`${rota}/novo`}>
        <PessoaFormulario cadastro={cadastro} />
      </Provedores>,
    );

    expect(screen.getByRole("heading", { name: `Novo ${nome}` })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), "Maria Exemplo");
    await userEvent.click(screen.getByRole("button", { name: `Cadastrar ${nome}` }));

    await waitFor(() => expect(fn(criar)).toHaveBeenCalledOnce());
    expect(fn(criar).mock.calls[0]?.[0]).toMatchObject({ nome: "Maria Exemplo", versao: null });
  });

  it("a edição carrega pela API e envia a versão que foi carregada", async () => {
    fn(obter).mockResolvedValue({ registro: completo(), status: 200 });
    fn(atualizar).mockResolvedValue({ ok: true, registro: completo({ versao: 4 }) });
    render(
      <Provedores rota={`${rota}/p1/editar`}>
        <PessoaFormulario cadastro={cadastro} id="p1" editar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Maria Exemplo")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), " Souza");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(fn(atualizar)).toHaveBeenCalledOnce());
    expect(fn(atualizar).mock.calls[0]?.[0]).toBe("p1");
    expect(fn(atualizar).mock.calls[0]?.[1]).toMatchObject({ nome: "Maria Exemplo Souza", versao: 3 });
  });

  it("desativado mostra o aviso deste cadastro", async () => {
    fn(obter).mockResolvedValue({ registro: completo({ ativo: false }), status: 200 });
    render(
      <Provedores rota={`${rota}/p1`}>
        <PessoaFormulario cadastro={cadastro} id="p1" />
      </Provedores>,
    );

    expect(await screen.findByText(aviso)).toBeInTheDocument();
  });
});

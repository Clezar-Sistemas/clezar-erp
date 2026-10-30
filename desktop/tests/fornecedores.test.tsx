// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "../src/renderer/src/components/Confirmacao";
import { ToastProvider } from "../src/renderer/src/components/Toasts";
import { AtalhosProvider } from "../src/renderer/src/lib/atalhos";
import { NavegacaoProvider } from "../src/renderer/src/lib/navegacao";
import type { PessoaCompleta } from "../src/renderer/src/pessoas/cadastro";

const api = vi.hoisted(() => ({
  obterFornecedor: vi.fn(),
  criarFornecedor: vi.fn(),
  atualizarFornecedor: vi.fn(),
  alterarSituacaoDoFornecedor: vi.fn(),
  carregarFornecedores: vi.fn(),
}));

vi.mock("../src/renderer/src/fornecedores/api", () => api);

const { PessoaFormulario } = await import("../src/renderer/src/pessoas/PessoaFormulario");
const { CADASTRO_DE_FORNECEDORES } = await import("../src/renderer/src/fornecedores/cadastro");

function completo(extra: Partial<PessoaCompleta> = {}): PessoaCompleta {
  return {
    id: "f1", nome: "Foco Distribuidora", documento: "52998224725", telefone: "41999998888", email: null, cep: null, logradouro: null, numero: null,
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
  Object.values(api).forEach((f) => f.mockReset());
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

describe("cadastro de fornecedor (a mesma tela de pessoa, com os textos e a API de fornecedor)", () => {
  it("o cadastro novo usa os textos de fornecedor, grava pela API de fornecedores e não tem a chave de fornecedora", async () => {
    api.criarFornecedor.mockResolvedValue({ ok: true, registro: completo() });
    render(
      <Provedores rota="compras/fornecedores/novo">
        <PessoaFormulario cadastro={CADASTRO_DE_FORNECEDORES} />
      </Provedores>,
    );

    expect(screen.getByRole("heading", { name: "Novo fornecedor" })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), "Foco Distribuidora");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar fornecedor" }));

    await waitFor(() => expect(api.criarFornecedor).toHaveBeenCalledOnce());
    expect(api.criarFornecedor.mock.calls[0]?.[0]).toMatchObject({ nome: "Foco Distribuidora", versao: null });
  });

  it("consulta e edição carregam pela API de fornecedores e enviam a versão que foi carregada", async () => {
    api.obterFornecedor.mockResolvedValue({ registro: completo(), status: 200 });
    api.atualizarFornecedor.mockResolvedValue({ ok: true, registro: completo({ versao: 4 }) });
    render(
      <Provedores rota="compras/fornecedores/f1/editar">
        <PessoaFormulario cadastro={CADASTRO_DE_FORNECEDORES} id="f1" editar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Foco Distribuidora")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), " Souza");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(api.atualizarFornecedor).toHaveBeenCalledOnce());
    expect(api.atualizarFornecedor.mock.calls[0]?.[0]).toBe("f1");
    expect(api.atualizarFornecedor.mock.calls[0]?.[1]).toMatchObject({ nome: "Foco Distribuidora Souza", versao: 3 });
  });

  it("fornecedor desativado mostra o aviso da ficha, não o de venda", async () => {
    api.obterFornecedor.mockResolvedValue({ registro: completo({ ativo: false }), status: 200 });
    render(
      <Provedores rota="compras/fornecedores/f1">
        <PessoaFormulario cadastro={CADASTRO_DE_FORNECEDORES} id="f1" />
      </Provedores>,
    );

    expect(await screen.findByText("Fornecedor desativado: não aparece nas buscas de compra.")).toBeInTheDocument();
  });
});

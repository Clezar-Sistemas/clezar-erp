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
  obterRevendedor: vi.fn(),
  criarRevendedor: vi.fn(),
  atualizarRevendedor: vi.fn(),
  alterarSituacaoDoRevendedor: vi.fn(),
  carregarRevendedores: vi.fn(),
}));

vi.mock("../src/renderer/src/revendedores/api", () => api);

const { PessoaFormulario } = await import("../src/renderer/src/pessoas/PessoaFormulario");
const { CADASTRO_DE_REVENDEDORES } = await import("../src/renderer/src/revendedores/cadastro");

function completo(extra: Partial<PessoaCompleta> = {}): PessoaCompleta {
  return {
    id: "r1", nome: "Rita Revenda", documento: "52998224725", telefone: "41999998888", email: null, cep: null, logradouro: null, numero: null,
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

describe("cadastro de revendedor (a mesma tela de pessoa, com os textos e a API de revendedor)", () => {
  it("o cadastro novo usa os textos de revendedor, grava pela API de revendedores e não tem a chave de revendedora", async () => {
    api.criarRevendedor.mockResolvedValue({ ok: true, registro: completo() });
    render(
      <Provedores rota="fichas/revendedores/novo">
        <PessoaFormulario cadastro={CADASTRO_DE_REVENDEDORES} />
      </Provedores>,
    );

    expect(screen.getByRole("heading", { name: "Novo revendedor" })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), "Rita Revenda");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar revendedor" }));

    await waitFor(() => expect(api.criarRevendedor).toHaveBeenCalledOnce());
    expect(api.criarRevendedor.mock.calls[0]?.[0]).toMatchObject({ nome: "Rita Revenda", versao: null });
  });

  it("consulta e edição carregam pela API de revendedores e enviam a versão que foi carregada", async () => {
    api.obterRevendedor.mockResolvedValue({ registro: completo(), status: 200 });
    api.atualizarRevendedor.mockResolvedValue({ ok: true, registro: completo({ versao: 4 }) });
    render(
      <Provedores rota="fichas/revendedores/r1/editar">
        <PessoaFormulario cadastro={CADASTRO_DE_REVENDEDORES} id="r1" editar />
      </Provedores>,
    );

    expect(await screen.findByDisplayValue("Rita Revenda")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome"), " Souza");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(api.atualizarRevendedor).toHaveBeenCalledOnce());
    expect(api.atualizarRevendedor.mock.calls[0]?.[0]).toBe("r1");
    expect(api.atualizarRevendedor.mock.calls[0]?.[1]).toMatchObject({ nome: "Rita Revenda Souza", versao: 3 });
  });

  it("revendedor desativado mostra o aviso da ficha, não o de venda", async () => {
    api.obterRevendedor.mockResolvedValue({ registro: completo({ ativo: false }), status: 200 });
    render(
      <Provedores rota="fichas/revendedores/r1">
        <PessoaFormulario cadastro={CADASTRO_DE_REVENDEDORES} id="r1" />
      </Provedores>,
    );

    expect(await screen.findByText("Revendedor desativado: não aparece nas buscas de ficha.")).toBeInTheDocument();
  });
});

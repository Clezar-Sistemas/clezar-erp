// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MinhaContaDialogo } from "@/app/MinhaContaDialogo";
import { RedefinirSenhaDialogo } from "@/features/administracao/usuarios/RedefinirSenhaDialogo";
import { paraPedido, VALORES_EM_BRANCO } from "@/features/pessoas/valores";
import { ToastProvider } from "@/shared/ui/Toasts";

const trocarSenha = vi.fn();
const aoFechar = vi.fn();

beforeEach(() => {
  Object.assign(window, { clezar: { sessao: { trocarSenha, recarregar: vi.fn() } } });
});

afterEach(() => vi.clearAllMocks());

async function preencher(atual: string, nova: string, confirmacao: string) {
  render(
    <ToastProvider>
      <MinhaContaDialogo nome="Ana Teste" login="ana.teste" aoFechar={aoFechar} />
    </ToastProvider>,
  );
  const usuario = userEvent.setup();
  await usuario.type(screen.getByLabelText("Senha atual"), atual);
  await usuario.type(screen.getByLabelText("Nova senha"), nova);
  await usuario.type(screen.getByLabelText("Repita a nova senha"), confirmacao);
  await usuario.click(screen.getByRole("button", { name: "Salvar senha" }));
}

describe("Minha conta", () => {
  it("troca a senha e fecha", async () => {
    trocarSenha.mockResolvedValue({ ok: true });

    await preencher("Atual-123", "NovaSenha-123", "NovaSenha-123");

    expect(trocarSenha).toHaveBeenCalledWith("Atual-123", "NovaSenha-123");
    expect(await screen.findByText("Senha alterada.")).toBeInTheDocument();
    expect(aoFechar).toHaveBeenCalled();
  });

  it("não envia quando a confirmação não confere", async () => {
    await preencher("Atual-123", "NovaSenha-123", "Outra-123");

    expect(await screen.findByText("As senhas não conferem.")).toBeInTheDocument();
    expect(trocarSenha).not.toHaveBeenCalled();
  });

  it("mostra a recusa do servidor e continua aberta", async () => {
    trocarSenha.mockResolvedValue({ ok: false, erro: "A senha atual está incorreta." });

    await preencher("errada", "NovaSenha-123", "NovaSenha-123");

    expect(await screen.findByText("A senha atual está incorreta.")).toBeInTheDocument();
    expect(aoFechar).not.toHaveBeenCalled();
  });
});

describe("foto no pedido da pessoa", () => {
  const pedido = (foto: string, comFoto = true) => paraPedido({ ...VALORES_EM_BRANCO, nome: "Ana", foto }, null, false, comFoto);

  it("vai o arquivo novo, vazio para remover e nulo para manter", () => {
    expect(pedido("data:image/jpeg;base64,QUJD")).toMatchObject({ foto: "QUJD" });
    expect(pedido("")).toMatchObject({ foto: "" });
    expect(pedido("https://fotos/ana.jpg")).toMatchObject({ foto: null });
  });

  it("não vai nos cadastros sem foto", () => {
    expect(pedido("", false)).not.toHaveProperty("foto");
  });
});

describe("redefinir a senha de um usuário", () => {
  const usuario = { id: "u1", nome: "Bia", login: "bia", ativo: true, administrador: false, empresaIds: [], versao: 1 };

  async function redefinir(status: number, corpo: unknown) {
    const requisitar = vi.fn().mockResolvedValue({ status, cabecalhos: { "content-type": "application/json" }, corpo: JSON.stringify(corpo) });
    Object.assign(window, { clezar: { api: { requisitar } } });
    render(
      <ToastProvider>
        <RedefinirSenhaDialogo usuario={usuario} aoFechar={aoFechar} />
      </ToastProvider>,
    );
    const pessoa = userEvent.setup();
    await pessoa.type(screen.getByLabelText("Senha temporária"), "Nova-1234");
    await pessoa.click(screen.getByRole("button", { name: "Redefinir senha" }));
    return requisitar;
  }

  it("envia a senha temporária e fecha", async () => {
    const requisitar = await redefinir(200, usuario);

    expect(await screen.findByText("Senha de Bia redefinida.")).toBeInTheDocument();
    expect(requisitar).toHaveBeenCalledWith(expect.objectContaining({ caminho: "/api/administracao/usuarios/u1/senha-temporaria", corpo: JSON.stringify({ senhaTemporaria: "Nova-1234" }) }));
    expect(aoFechar).toHaveBeenCalled();
  });
});

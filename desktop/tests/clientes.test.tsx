// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ClienteCompleto, ClienteResumo } from "../src/renderer/src/clientes/api";
import { SeletorDeCliente } from "../src/renderer/src/clientes/SeletorDeCliente";
import { deClienteParaValores, esquemaDoCliente, VALORES_EM_BRANCO } from "../src/renderer/src/clientes/esquema";
import { ConfirmacaoProvider } from "../src/renderer/src/components/Confirmacao";
import { ToastProvider } from "../src/renderer/src/components/Toasts";
import { AtalhosProvider } from "../src/renderer/src/lib/atalhos";
import { NavegacaoProvider } from "../src/renderer/src/lib/navegacao";

const api = vi.hoisted(() => ({
  obterCliente: vi.fn(),
  criarCliente: vi.fn(),
  atualizarCliente: vi.fn(),
  alterarSituacao: vi.fn(),
}));

vi.mock("../src/renderer/src/clientes/api", async (importarOriginal) => ({
  ...(await importarOriginal<typeof import("../src/renderer/src/clientes/api")>()),
  obterCliente: api.obterCliente,
  criarCliente: api.criarCliente,
  atualizarCliente: api.atualizarCliente,
  alterarSituacao: api.alterarSituacao,
}));

const { ClienteFormulario } = await import("../src/renderer/src/clientes/ClienteFormulario");
const { paraPedido } = await import("../src/renderer/src/clientes/api");

function resumo(nome: string, extra: Partial<ClienteResumo> = {}): ClienteResumo {
  return { id: `id-${nome}`, nome, tipoDePreco: "Varejo", ehRevendedora: false, documento: null, telefone: null, cidade: null, uf: null, ativo: true, ...extra };
}

function completo(extra: Partial<ClienteCompleto> = {}): ClienteCompleto {
  return {
    id: "c1", nome: "Ana Souza", tipoDePreco: "Varejo", ehRevendedora: false, documento: "52998224725", telefone: "41999998888", email: "ana@exemplo.com",
    cep: "80010000", logradouro: "Rua A", numero: "10", complemento: null, bairro: "Centro", cidade: "Curitiba", uf: "PR", observacao: null, ativo: true, versao: 7, ...extra,
  };
}

function Provedores({ children, rota = "cadastros/clientes/novo" }: { children: React.ReactNode; rota?: string }) {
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

describe("esquema do cliente e conversões", () => {
  const ok = { ...VALORES_EM_BRANCO, nome: "Ana" };

  it("aceita o mínimo (só o nome) e rejeita dados ruins com mensagens em português", () => {
    expect(esquemaDoCliente.safeParse(ok).success).toBe(true);
    const mensagens = (v: object) => esquemaDoCliente.safeParse({ ...ok, ...v }).error?.issues.map((i) => i.message) ?? [];
    expect(mensagens({ nome: "A" })).toContain("Informe o nome (mínimo 2 letras).");
    expect(mensagens({ documento: "111.111.111-11" })).toContain("CPF ou CNPJ inválido.");
    expect(mensagens({ documento: "529.982.247-25" })).toEqual([]);
    expect(mensagens({ telefone: "123" })).toContain("Telefone inválido. Informe o DDD e o número.");
    expect(mensagens({ email: "x" })).toContain("E-mail inválido.");
    expect(mensagens({ cep: "123" })).toContain("CEP inválido.");
    expect(mensagens({ uf: "XX" })).toContain("UF inválida.");
    expect(mensagens({ ehRevendedora: true, tipoDePreco: "Varejo" })).toContain("Revendedora usa preço de atacado.");
  });

  it("converte formulário → pedido: dígitos puros, vazio vira null e revendedora vai a atacado", () => {
    const pedido = paraPedido({ ...ok, documento: "529.982.247-25", telefone: "(41) 99999-8888", cep: "80010-000", email: " ", ehRevendedora: true }, 3);

    expect(pedido).toMatchObject({ nome: "Ana", documento: "52998224725", telefone: "41999998888", cep: "80010000", email: null, tipoDePreco: "Atacado", ehRevendedora: true, versao: 3 });
    expect(paraPedido(ok, null)).toMatchObject({ documento: null, telefone: null, versao: null, tipoDePreco: "Varejo" });
  });

  it("converte cadastro → formulário com máscaras", () => {
    expect(deClienteParaValores(completo())).toMatchObject({ documento: "529.982.247-25", telefone: "(41) 99999-8888", cep: "80010-000", complemento: "", uf: "PR" });
  });
});

describe("SeletorDeCliente", () => {
  function Teste({ buscar, criar, permitirCadastro = false, atrasoMs = 10 }: { buscar: (t: string, s: AbortSignal) => Promise<ClienteResumo[]>; criar?: never; permitirCadastro?: boolean; atrasoMs?: number }) {
    const [valor, setValor] = useState<ClienteResumo | null>(null);
    return <SeletorDeCliente valor={valor} aoEscolher={setValor} buscar={buscar} atrasoMs={atrasoMs} permitirCadastro={permitirCadastro} criar={criar} />;
  }

  it("abre com os primeiros clientes, escolhe pelas setas e Enter, e mostra o escolhido", async () => {
    const buscar = vi.fn(async () => [resumo("Ana", { telefone: "41999998888" }), resumo("Bia", { ehRevendedora: true, tipoDePreco: "Atacado" })]);
    render(<Teste buscar={buscar} />);

    await userEvent.click(screen.getByRole("combobox", { name: "Cliente" }));
    expect(await screen.findByRole("option", { name: /Ana/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Ana/ })).toHaveTextContent("(41) 99999-8888");
    expect(screen.getByRole("option", { name: /Bia/ })).toHaveTextContent("Revendedora");

    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByText("Bia")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Trocar cliente \(Bia\)/ })).toBeInTheDocument();
  });

  it("uma consulta por pausa na digitação, com o termo completo", async () => {
    const buscar = vi.fn(async (_termo: string) => [resumo("Ana")]);
    // Pausa longa: em máquina lenta (CI), digitar os 7 caracteres pode levar mais que os 10 ms dos outros testes.
    render(<Teste buscar={buscar} atrasoMs={600} />);
    await userEvent.click(screen.getByRole("combobox"));
    await screen.findByRole("option", { name: /Ana/ });
    buscar.mockClear();

    await userEvent.type(screen.getByRole("combobox"), "529.982");

    await waitFor(() => expect(buscar).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(buscar.mock.calls[0]?.[0]).toBe("529.982");
  });

  it("resposta de uma digitação antiga não sobrescreve a mais nova", async () => {
    const respostas: Record<string, (r: ClienteResumo[]) => void> = {};
    const buscar = vi.fn((termo: string) => new Promise<ClienteResumo[]>((resolve) => (respostas[termo] = resolve)));
    render(<Teste buscar={buscar} />);
    await userEvent.click(screen.getByRole("combobox"));
    await waitFor(() => expect(respostas[""]).toBeDefined());
    await userEvent.type(screen.getByRole("combobox"), "x");
    await waitFor(() => expect(respostas["x"]).toBeDefined());

    act(() => respostas["x"]!([resumo("Nova")]));
    act(() => respostas[""]!([resumo("Velha")]));

    expect(await screen.findByRole("option", { name: /Nova/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Velha/ })).not.toBeInTheDocument();
  });

  it("Esc fecha a lista sem escolher", async () => {
    render(<Teste buscar={async () => [resumo("Ana")]} />);
    await userEvent.click(screen.getByRole("combobox"));
    await screen.findByRole("option", { name: /Ana/ });

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-expanded", "false");
  });

  it("avisa quando a busca falha e quando não há ninguém", async () => {
    const { unmount } = render(<Teste buscar={async () => Promise.reject(new Error("sem rede"))} />);
    await userEvent.click(screen.getByRole("combobox"));
    expect(await screen.findByText("Não foi possível buscar agora. Tente de novo.")).toBeInTheDocument();
    unmount();

    render(<Teste buscar={async () => []} />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.type(screen.getByRole("combobox"), "zzz");
    expect(await screen.findByText("Nenhum cliente encontrado.")).toBeInTheDocument();
  });

  it("sem resultado, oferece cadastrar; o cadastro rápido volta com o cliente já escolhido", async () => {
    const criar = vi.fn(async () => ({ ok: true as const, cliente: completo({ id: "novo", nome: "Maria Nova", telefone: "41988887777", documento: null }) }));
    function Com() {
      const [valor, setValor] = useState<ClienteResumo | null>(null);
      return <SeletorDeCliente valor={valor} aoEscolher={setValor} buscar={async () => []} atrasoMs={10} permitirCadastro criar={criar as never} />;
    }
    render(<Com />);
    await userEvent.type(screen.getByRole("combobox"), "Maria Nova");
    expect(await screen.findByText(/Cadastrar “Maria Nova”/)).toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    const dialogo = await screen.findByRole("heading", { name: "Cadastro rápido de cliente" });
    expect(dialogo).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Maria Nova");
    await userEvent.type(screen.getByLabelText("Telefone (opcional)"), "41988887777");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar e escolher" }));

    await waitFor(() => expect(screen.getByRole("button", { name: /Trocar cliente \(Maria Nova\)/ })).toBeInTheDocument());
    expect(criar).toHaveBeenCalledOnce();
    expect((criar.mock.calls[0] as unknown as [{ nome: string; telefone: string }])[0]).toMatchObject({ nome: "Maria Nova", telefone: "41988887777" });
  });

  it("o cadastro rápido valida antes de enviar", async () => {
    const criar = vi.fn();
    function Com() {
      const [valor, setValor] = useState<ClienteResumo | null>(null);
      return <SeletorDeCliente valor={valor} aoEscolher={setValor} buscar={async () => []} atrasoMs={10} permitirCadastro criar={criar as never} />;
    }
    render(<Com />);
    await userEvent.type(screen.getByRole("combobox"), "Jo");
    await screen.findByText(/Cadastrar “Jo”/);
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("heading", { name: "Cadastro rápido de cliente" });
    await userEvent.type(screen.getByLabelText("Telefone (opcional)"), "123");

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar e escolher" }));

    expect(await screen.findByText("Telefone inválido. Informe o DDD e o número.")).toBeInTheDocument();
    expect(criar).not.toHaveBeenCalled();
  });
});

describe("ClienteFormulario", () => {
  it("novo cliente: máscaras na digitação, envia dígitos e idempotência fica por conta da API", async () => {
    api.criarCliente.mockResolvedValue({ ok: true, cliente: completo() });
    render(
      <Provedores>
        <ClienteFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Ana Souza");
    await userEvent.type(screen.getByLabelText("CPF ou CNPJ"), "52998224725");
    expect(screen.getByLabelText("CPF ou CNPJ")).toHaveValue("529.982.247-25");
    await userEvent.type(screen.getByLabelText("Telefone"), "41999998888");
    expect(screen.getByLabelText("Telefone")).toHaveValue("(41) 99999-8888");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.criarCliente).toHaveBeenCalledOnce());
    expect(api.criarCliente.mock.calls[0]?.[0]).toMatchObject({ nome: "Ana Souza", documento: "52998224725", telefone: "41999998888", versao: null });
  });

  it("revendedora trava o preço em atacado", async () => {
    render(
      <Provedores>
        <ClienteFormulario />
      </Provedores>,
    );

    await userEvent.click(screen.getByRole("checkbox", { name: "É revendedora" }));

    await waitFor(() => expect(screen.getByLabelText("Preço praticado")).toHaveValue("Atacado"));
    expect(screen.getByLabelText("Preço praticado")).toBeDisabled();
  });

  it("documento repetido (409 do servidor) aparece no campo", async () => {
    api.criarCliente.mockResolvedValue({ ok: false, campos: { documento: "Já existe um cliente com este CPF/CNPJ." } });
    render(
      <Provedores>
        <ClienteFormulario />
      </Provedores>,
    );
    await userEvent.type(screen.getByLabelText("Nome"), "Outra Ana");
    await userEvent.type(screen.getByLabelText("CPF ou CNPJ"), "52998224725");

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Já existe um cliente com este CPF/CNPJ.")).toBeInTheDocument();
    expect(screen.getByLabelText("CPF ou CNPJ")).toHaveAttribute("aria-invalid", "true");
  });

  it("consulta é somente leitura, com Editar e Desativar (com confirmação)", async () => {
    api.obterCliente.mockResolvedValue({ cliente: completo(), status: 200 });
    api.alterarSituacao.mockResolvedValue(true);
    render(
      <Provedores rota="cadastros/clientes/c1">
        <ClienteFormulario id="c1" />
      </Provedores>,
    );

    expect(await screen.findByRole("heading", { name: "Ana Souza" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toBeDisabled();
    expect(screen.getByLabelText("CPF ou CNPJ")).toHaveValue("529.982.247-25");
    expect(screen.queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Desativar" }));
    expect(await screen.findByRole("heading", { name: "Desativar cliente?" })).toBeInTheDocument();
    expect(api.alterarSituacao).not.toHaveBeenCalled();
    const dialogo = screen.getByRole("heading", { name: "Desativar cliente?" }).closest("dialog")!;
    await userEvent.click(within(dialogo).getByRole("button", { name: "Desativar" }));

    await waitFor(() => expect(api.alterarSituacao).toHaveBeenCalledWith("c1", false));
  });

  it("edição envia a versão que foi carregada", async () => {
    api.obterCliente.mockResolvedValue({ cliente: completo({ versao: 41 }), status: 200 });
    api.atualizarCliente.mockResolvedValue({ ok: true, cliente: completo({ versao: 42, nome: "Ana Editada" }) });
    render(
      <Provedores rota="cadastros/clientes/c1/editar">
        <ClienteFormulario id="c1" editar />
      </Provedores>,
    );
    await screen.findByDisplayValue("Ana Souza");

    await userEvent.type(screen.getByLabelText("Nome"), " Editada");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.atualizarCliente).toHaveBeenCalledOnce());
    expect(api.atualizarCliente.mock.calls[0]?.[0]).toBe("c1");
    expect(api.atualizarCliente.mock.calls[0]?.[1]).toMatchObject({ nome: "Ana Souza Editada", versao: 41 });
  });

  it("cliente que não existe mostra o estado de erro", async () => {
    api.obterCliente.mockResolvedValue({ status: 404 });
    render(
      <Provedores rota="cadastros/clientes/x">
        <ClienteFormulario id="x" />
      </Provedores>,
    );

    expect(await screen.findByText("Não encontrado")).toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ClienteCompleto, ClienteResumo } from "@/features/pessoas/clientes/api";
import { SeletorDeCliente } from "@/features/pessoas/clientes/SeletorDeCliente";
import { dePessoaParaValores, esquemaDePessoa, VALORES_EM_BRANCO } from "@/features/pessoas/valores";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";

const endereco = vi.hoisted(() => ({ consultarCep: vi.fn(), localizar: vi.fn(), cidades: vi.fn(async () => ({ ok: false as const, erro: "sem lista" })) }));

const api = vi.hoisted(() => ({
  obterCliente: vi.fn(),
  criarCliente: vi.fn(),
  atualizarCliente: vi.fn(),
  alterarSituacao: vi.fn(),
}));

vi.mock("@/features/pessoas/clientes/api", async (importarOriginal) => ({
  ...(await importarOriginal<typeof import("@/features/pessoas/clientes/api")>()),
  obterCliente: api.obterCliente,
  criarCliente: api.criarCliente,
  atualizarCliente: api.atualizarCliente,
  alterarSituacao: api.alterarSituacao,
}));

const { PessoaFormulario } = await import("@/features/pessoas/PessoaFormulario");
const { CADASTRO_DE_CLIENTES } = await import("@/features/pessoas/clientes/cadastro");

/** A tela de cadastro de pessoa, com a configuração de cliente (é assim que o app a monta). */
function ClienteFormulario(props: { id?: string; editar?: boolean; duplicar?: boolean }) {
  return <PessoaFormulario cadastro={CADASTRO_DE_CLIENTES} {...props} />;
}
const { paraPedido } = await import("@/features/pessoas/valores");

function resumo(nome: string, extra: Partial<ClienteResumo> = {}): ClienteResumo {
  return { id: `id-${nome}`, nome, documento: null, telefone: null, cidade: null, uf: null, ativo: true, ...extra };
}

function completo(extra: Partial<ClienteCompleto> = {}): ClienteCompleto {
  return {
    id: "c1", nome: "Ana Souza", documento: "52998224725", telefone: "41999998888", email: "ana@exemplo.com",
    cep: "80010000", logradouro: "Rua A", numero: "10", complemento: null, bairro: "Centro", cidade: "Curitiba", uf: "PR", latitude: null, longitude: null, observacao: null, ativo: true, versao: 7, ...extra,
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
    expect(esquemaDePessoa.safeParse(ok).success).toBe(true);
    const mensagens = (v: object) => esquemaDePessoa.safeParse({ ...ok, ...v }).error?.issues.map((i) => i.message) ?? [];
    expect(mensagens({ nome: "A" })).toContain("Informe o nome (mínimo 2 letras).");
    expect(mensagens({ documento: "111.111.111-11" })).toContain("CPF ou CNPJ inválido.");
    expect(mensagens({ documento: "529.982.247-25" })).toEqual([]);
    expect(mensagens({ telefone: "123" })).toContain("Telefone inválido. Informe o DDD e o número.");
    expect(mensagens({ email: "x" })).toContain("E-mail inválido.");
    expect(mensagens({ cep: "123" })).toContain("CEP inválido.");
    expect(mensagens({ uf: "XX" })).toContain("UF inválida.");
  });

  it("converte formulário → pedido: dígitos puros, vazio vira null", () => {
    const pedido = paraPedido({ ...ok, documento: "529.982.247-25", telefone: "(41) 99999-8888", cep: "80010-000", email: " " }, 3);

    expect(pedido).toMatchObject({ nome: "Ana", documento: "52998224725", telefone: "41999998888", cep: "80010000", email: null, versao: 3 });
    expect(paraPedido(ok, null)).toMatchObject({ documento: null, telefone: null, versao: null });
  });

  it("converte cadastro → formulário com máscaras", () => {
    expect(dePessoaParaValores(completo())).toMatchObject({ documento: "529.982.247-25", telefone: "(41) 99999-8888", cep: "80010-000", complemento: "", uf: "PR" });
  });
});

describe("SeletorDeCliente", () => {
  function Teste({ buscar, criar, permitirCadastro = false, atrasoMs = 10 }: { buscar: (t: string, s: AbortSignal) => Promise<ClienteResumo[]>; criar?: never; permitirCadastro?: boolean; atrasoMs?: number }) {
    const [valor, setValor] = useState<ClienteResumo | null>(null);
    return (
      <ToastProvider>
        <SeletorDeCliente valor={valor} aoEscolher={setValor} buscar={buscar} atrasoMs={atrasoMs} permitirCadastro={permitirCadastro} criar={criar} />
      </ToastProvider>
    );
  }

  it("clicar no campo não lista ninguém; depois de digitar, escolhe pelas setas e Enter e mostra o escolhido", async () => {
    const buscar = vi.fn(async () => [resumo("Ana", { telefone: "41999998888" }), resumo("Bia", { cidade: "Curitiba" })]);
    render(<Teste buscar={buscar} />);

    await userEvent.click(screen.getByRole("combobox", { name: "Cliente" }));
    expect(screen.queryByRole("option", { name: /Ana/ })).not.toBeInTheDocument();
    expect(buscar).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole("combobox", { name: "Cliente" }), "a");
    expect(await screen.findByRole("option", { name: /Ana/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Ana/ })).toHaveTextContent("(41) 99999-8888");
    expect(screen.getByRole("option", { name: /Bia/ })).toHaveTextContent("Curitiba");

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

    await userEvent.type(screen.getByRole("combobox"), "529.982");

    await waitFor(() => expect(buscar).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(buscar.mock.calls[0]?.[0]).toBe("529.982");
  });

  it("resposta de uma digitação antiga não sobrescreve a mais nova", async () => {
    const respostas: Record<string, (r: ClienteResumo[]) => void> = {};
    const buscar = vi.fn((termo: string) => new Promise<ClienteResumo[]>((resolve) => (respostas[termo] = resolve)));
    render(<Teste buscar={buscar} />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.type(screen.getByRole("combobox"), "x");
    await waitFor(() => expect(respostas["x"]).toBeDefined());
    await userEvent.type(screen.getByRole("combobox"), "y");
    await waitFor(() => expect(respostas["xy"]).toBeDefined());

    act(() => respostas["xy"]!([resumo("Nova")]));
    act(() => respostas["x"]!([resumo("Velha")]));

    expect(await screen.findByRole("option", { name: /Nova/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Velha/ })).not.toBeInTheDocument();
  });

  it("Esc fecha a lista sem escolher", async () => {
    render(<Teste buscar={async () => [resumo("Ana")]} />);
    await userEvent.type(screen.getByRole("combobox"), "a");
    await screen.findByRole("option", { name: /Ana/ });

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-expanded", "false");
  });

  it("avisa quando a busca falha e quando não há ninguém", async () => {
    const { unmount } = render(<Teste buscar={async () => Promise.reject(new Error("sem rede"))} />);
    await userEvent.type(screen.getByRole("combobox"), "a");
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
    render(
      <ToastProvider>
        <Com />
      </ToastProvider>,
    );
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
    render(
      <ToastProvider>
        <Com />
      </ToastProvider>,
    );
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
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar cliente" }));

    await waitFor(() => expect(api.criarCliente).toHaveBeenCalledOnce());
    expect(api.criarCliente.mock.calls[0]?.[0]).toMatchObject({ nome: "Ana Souza", documento: "52998224725", telefone: "41999998888", versao: null });
  });

  it("observações aceitam várias linhas: Enter quebra a linha, não envia o formulário, e as quebras vão para a API", async () => {
    api.criarCliente.mockReset();
    api.criarCliente.mockResolvedValue({ ok: true, cliente: completo() });
    render(
      <Provedores>
        <ClienteFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Ana Obs");
    const obs = screen.getByRole("textbox", { name: "Observações" });
    expect(obs.tagName).toBe("TEXTAREA");
    await userEvent.type(obs, "primeira linha{Enter}segunda linha");
    expect(obs).toHaveValue("primeira linha\nsegunda linha");
    expect(api.criarCliente).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar cliente" }));
    await waitFor(() => expect(api.criarCliente).toHaveBeenCalledOnce());
    expect(api.criarCliente.mock.calls[0]?.[0]).toMatchObject({ observacao: "primeira linha\nsegunda linha" });
  });

  it("cliente não é revendedor: o cadastro não tem a chave de revendedora (isso é outro cadastro, em Fichas)", async () => {
    render(
      <Provedores>
        <ClienteFormulario />
      </Provedores>,
    );

    expect(screen.getByLabelText("Nome")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByText(/revendedor/i)).not.toBeInTheDocument();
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

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar cliente" }));

    expect(await screen.findByText("Já existe um cliente com este CPF/CNPJ.")).toBeInTheDocument();
    expect(screen.getByLabelText("CPF ou CNPJ")).toHaveAttribute("aria-invalid", "true");
  });

  it("consulta é somente leitura, só com Editar e Voltar (sem desativar)", async () => {
    api.obterCliente.mockResolvedValue({ cliente: completo(), status: 200 });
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
    expect(screen.getByRole("button", { name: "Voltar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Desativar|Reativar|Inativar/ })).not.toBeInTheDocument();

    // Os botões da consulta ficam dentro do formulário: clicar neles nunca pode salvar o cadastro.
    await userEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(api.atualizarCliente).not.toHaveBeenCalled();
    expect(api.criarCliente).not.toHaveBeenCalled();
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
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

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

describe("Endereço do cliente: CEP (ViaCEP) e mapa (OpenStreetMap)", () => {
  const tudo = { ok: true as const, logradouro: "Rua XV de Novembro", bairro: "Centro", cidade: "Curitiba", uf: "PR" };

  function montarNovo() {
    (window as unknown as { clezar: unknown }).clezar = { endereco };
    endereco.consultarCep.mockReset();
    endereco.localizar.mockReset();
    api.criarCliente.mockReset();
    api.criarCliente.mockResolvedValue({ ok: true, cliente: completo() });
    render(
      <Provedores>
        <ClienteFormulario />
      </Provedores>,
    );
  }

  it("ao completar o CEP preenche rua, bairro, cidade e UF e leva o foco ao número", async () => {
    montarNovo();
    endereco.consultarCep.mockResolvedValue(tudo);

    await userEvent.type(screen.getByLabelText("CEP"), "80010000");

    await waitFor(() => expect(screen.getByLabelText("Rua")).toHaveValue("Rua XV de Novembro"));
    expect(endereco.consultarCep).toHaveBeenCalledExactlyOnceWith("80010000");
    expect(screen.getByLabelText("Bairro")).toHaveValue("Centro");
    expect(screen.getByLabelText("Cidade")).toHaveValue("Curitiba");
    expect(screen.getByLabelText("UF")).toHaveValue("PR");
    expect(screen.getByLabelText("Número")).toHaveFocus();
  });

  it("CEP não encontrado mostra o motivo e deixa o endereço como está", async () => {
    montarNovo();
    endereco.consultarCep.mockResolvedValue({ ok: false, erro: "CEP não encontrado. Preencha o endereço manualmente." });
    await userEvent.type(screen.getByLabelText("Rua"), "Minha rua");

    await userEvent.type(screen.getByLabelText("CEP"), "99999999");

    expect(await screen.findByText("CEP não encontrado. Preencha o endereço manualmente.")).toBeInTheDocument();
    expect(screen.getByLabelText("Rua")).toHaveValue("Minha rua");
  });

  it("cadastro que já existe não consulta o CEP ao abrir", async () => {
    (window as unknown as { clezar: unknown }).clezar = { endereco };
    endereco.consultarCep.mockReset();
    api.obterCliente.mockResolvedValue({ cliente: completo({ cep: "80010000" }), status: 200 });
    render(
      <Provedores rota="cadastros/clientes/c1/editar">
        <ClienteFormulario id="c1" editar />
      </Provedores>,
    );
    await screen.findByDisplayValue("Ana Souza");
    expect(endereco.consultarCep).not.toHaveBeenCalled();
  });

  it("o mapa aparece sozinho quando o endereço é informado, e a posição vai para a API como número", async () => {
    montarNovo();
    endereco.localizar.mockResolvedValue({ ok: true, latitude: -25.4284, longitude: -49.2733 });
    await userEvent.type(screen.getByLabelText("Nome"), "Ana Mapa");
    await userEvent.type(screen.getByLabelText("Rua"), "Rua XV de Novembro");
    await userEvent.type(screen.getByLabelText("Cidade"), "Curitiba");

    expect(await screen.findByRole("img", { name: "Mapa com a localização do endereço" }, { timeout: 3000 })).toBeInTheDocument();
    expect(endereco.localizar).toHaveBeenCalledOnce();
    expect(endereco.localizar).toHaveBeenCalledWith(expect.objectContaining({ logradouro: "Rua XV de Novembro", cidade: "Curitiba" }));
    expect(screen.getByText("-25.42840, -49.27330")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar cliente" }));
    await waitFor(() => expect(api.criarCliente).toHaveBeenCalledOnce());
    expect(api.criarCliente.mock.calls[0]?.[0]).toMatchObject({ latitude: -25.4284, longitude: -49.2733 });
  });

  it("sem cidade e rua o quadro explica o motivo; Localizar de novo fica no rodapé do mapa; mudar o CEP também", async () => {
    montarNovo();
    const botao = screen.getByRole("button", { name: /Localizar endereço no mapa/ });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    expect(botao).toHaveAccessibleDescription("Preencha a rua (ou o bairro) e a cidade: o mapa aparece sozinho.");

    endereco.localizar.mockResolvedValue({ ok: true, latitude: -25.4, longitude: -49.2 });
    endereco.consultarCep.mockResolvedValue(tudo);
    await userEvent.type(screen.getByLabelText("Rua"), "Rua A");
    await userEvent.type(screen.getByLabelText("Cidade"), "Curitiba");
    await screen.findByRole("img", { name: "Mapa com a localização do endereço" }, { timeout: 3000 });

    await userEvent.click(screen.getByRole("button", { name: "Localizar de novo" })); // no rodapé do mapa
    await waitFor(() => expect(endereco.localizar).toHaveBeenCalledTimes(2));
    await screen.findByRole("img", { name: "Mapa com a localização do endereço" });
    await userEvent.type(screen.getByLabelText("CEP"), "80010000"); // outro endereço: a posição antiga não vale mais
    await waitFor(() => expect(screen.queryByRole("img", { name: "Mapa com a localização do endereço" })).not.toBeInTheDocument());
  });

  it("mapa que não acha o endereço mostra o motivo", async () => {
    montarNovo();
    endereco.localizar.mockResolvedValue({ ok: false, erro: "Endereço não encontrado no mapa. Confira a rua e a cidade." });
    await userEvent.type(screen.getByLabelText("Rua"), "Rua Inexistente");
    await userEvent.type(screen.getByLabelText("Cidade"), "Curitiba");

    expect(await screen.findByText("Endereço não encontrado no mapa. Confira a rua e a cidade.", {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it("na edição, Salvar fica habilitado e funciona mesmo sem alterações", async () => {
    (window as unknown as { clezar: unknown }).clezar = { endereco: { ...endereco, localizar: vi.fn() } };
    api.obterCliente.mockResolvedValue({ cliente: completo({ latitude: -25.4, longitude: -49.2 }), status: 200 });
    api.atualizarCliente.mockReset();
    api.atualizarCliente.mockResolvedValue({ ok: true, cliente: completo({ versao: 8 }) });
    render(
      <Provedores rota="cadastros/clientes/c1/editar">
        <ClienteFormulario id="c1" editar />
      </Provedores>,
    );
    await screen.findByDisplayValue("Ana Souza");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(api.atualizarCliente).toHaveBeenCalledOnce());
  });

  it("cadastro sem posição: o mapa se acha sozinho ao abrir, na edição sem marcar alteração e na consulta também", async () => {
    (window as unknown as { clezar: unknown }).clezar = { endereco };
    endereco.localizar.mockReset();
    endereco.localizar.mockResolvedValue({ ok: true, latitude: -25.4, longitude: -49.2 });
    api.obterCliente.mockResolvedValue({ cliente: completo(), status: 200 });
    const { unmount } = render(
      <Provedores rota="cadastros/clientes/c1/editar">
        <ClienteFormulario id="c1" editar />
      </Provedores>,
    );
    expect(await screen.findByRole("img", { name: "Mapa com a localização do endereço" }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText("Não salvo")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar alterações" })).not.toHaveAttribute("aria-disabled");
    unmount();

    render(
      <Provedores rota="cadastros/clientes/c1">
        <ClienteFormulario id="c1" />
      </Provedores>,
    );
    expect(await screen.findByRole("img", { name: "Mapa com a localização do endereço" }, { timeout: 3000 })).toBeInTheDocument();
  });

  it("na consulta (somente leitura) o mapa aparece se houver posição e não há botões de localizar", async () => {
    (window as unknown as { clezar: unknown }).clezar = { endereco };
    api.obterCliente.mockResolvedValue({ cliente: completo({ latitude: -25.4284, longitude: -49.2733 }), status: 200 });
    render(
      <Provedores rota="cadastros/clientes/c1">
        <ClienteFormulario id="c1" />
      </Provedores>,
    );
    expect(await screen.findByRole("img", { name: "Mapa com a localização do endereço" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Localizar/ })).not.toBeInTheDocument();
  });
});

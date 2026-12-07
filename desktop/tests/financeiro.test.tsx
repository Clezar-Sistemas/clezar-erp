// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider } from "@/app/navegacao";
import type { CondicaoDePagamentoCompleto } from "@/features/compras/condicoes/api";
import type { MeioCompleto } from "@/features/financeiro/meios/api";

const bancos = vi.hoisted(() => ({ carregarBancos: vi.fn(), carregarTodosOsBancos: vi.fn() }));
const formas = vi.hoisted(() => ({
  obterCondicaoDePagamento: vi.fn(),
  criarCondicaoDePagamento: vi.fn(),
  atualizarCondicaoDePagamento: vi.fn(),
  alterarSituacaoDeCondicaoDePagamento: vi.fn(),
  carregarCondicoesDePagamento: vi.fn(),
}));
const meios = vi.hoisted(() => ({
  obterMeio: vi.fn(),
  criarMeio: vi.fn(),
  atualizarMeio: vi.fn(),
  alterarSituacaoDoMeio: vi.fn(),
  carregarMeios: vi.fn(),
  criarMeiosComuns: vi.fn(),
}));
const contas = vi.hoisted(() => ({
  obterContaBancaria: vi.fn(),
  criarContaBancaria: vi.fn(),
  atualizarContaBancaria: vi.fn(),
  alterarSituacaoDeContaBancaria: vi.fn(),
  carregarContasBancarias: vi.fn(),
}));

vi.mock("@/features/financeiro/bancos/api", () => bancos);
vi.mock("@/features/compras/condicoes/api", () => formas);
vi.mock("@/features/financeiro/meios/api", () => meios);
vi.mock("@/features/financeiro/contas/api", () => contas);

const { ContaBancariaFormulario } = await import("@/features/financeiro/contas/ContaBancariaFormulario");
const { CondicaoDePagamentoFormulario } = await import("@/features/compras/condicoes/CondicaoDePagamentoFormulario");
const { MeioFormulario } = await import("@/features/financeiro/meios/MeioFormulario");
const { MeiosLista } = await import("@/features/financeiro/meios/MeiosLista");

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
  for (const f of [...Object.values(bancos), ...Object.values(formas), ...Object.values(meios), ...Object.values(contas)]) f.mockReset();
  bancos.carregarTodosOsBancos.mockResolvedValue([
    { id: "b1", codigo: "341", nome: "ITAÚ UNIBANCO S.A." },
    { id: "b2", codigo: "197", nome: "STONE INSTITUIÇÃO DE PAGAMENTO S.A." },
  ]);
  contas.carregarContasBancarias.mockResolvedValue({ itens: [{ id: "c1", nome: "Itaú PJ", tipo: "ContaCorrente", ativo: true }], total: 1 });
  (window as unknown as { clezar?: unknown }).clezar = undefined;
});

describe("conta bancária", () => {
  it("o caixa não pede banco, agência nem número", async () => {
    render(
      <Provedores rota="financeiro/contas/novo">
        <ContaBancariaFormulario />
      </Provedores>,
    );

    expect(screen.getByLabelText("Agência")).toBeInTheDocument();
    expect(screen.getByLabelText("Número da conta")).toBeInTheDocument();

    await userEvent.click(screen.getByLabelText("Tipo"));
    await userEvent.click(await screen.findByRole("option", { name: "Caixa (dinheiro em espécie)" }));

    expect(screen.queryByLabelText("Agência")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Número da conta")).not.toBeInTheDocument();
    expect(screen.queryByText("Banco")).not.toBeInTheDocument();
  });
});

describe("conta bancária — escolha do banco", () => {
  it("acha o banco pela lista pronta, digitando parte do nome, e envia o id dele", async () => {
    contas.criarContaBancaria.mockResolvedValue({ ok: true, registro: {} });
    render(
      <Provedores rota="financeiro/contas/novo">
        <ContaBancariaFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Stone conta");
    await userEvent.type(screen.getByLabelText("Banco"), "stone");
    await userEvent.click(await screen.findByRole("option", { name: /197 · STONE/ }));
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar conta" }));

    await waitFor(() => expect(contas.criarContaBancaria).toHaveBeenCalledOnce());
    expect(contas.criarContaBancaria.mock.calls[0]?.[0]).toMatchObject({ nome: "Stone conta", tipo: "ContaCorrente", bancoId: "b2", saldoInicial: 0, versao: null });
  });

  it("conta no banco sem banco escolhido não vai para o servidor", async () => {
    render(
      <Provedores rota="financeiro/contas/novo">
        <ContaBancariaFormulario />
      </Provedores>,
    );

    await userEvent.type(screen.getByLabelText("Nome"), "Sem banco");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar conta" }));
    expect((await screen.findAllByText("Escolha o banco.")).length).toBeGreaterThan(0);
    expect(contas.criarContaBancaria).not.toHaveBeenCalled();
  });
});

describe("condição de pagamento", () => {
  it("mostra os vencimentos conforme as parcelas e pede o intervalo só com mais de uma", async () => {
    formas.criarCondicaoDePagamento.mockResolvedValue({ ok: true, registro: {} as CondicaoDePagamentoCompleto });
    render(
      <Provedores rota="compras/condicoes-de-pagamento/novo">
        <CondicaoDePagamentoFormulario />
      </Provedores>,
    );

    expect(screen.queryByLabelText("Intervalo entre parcelas (dias)")).not.toBeInTheDocument();
    expect(screen.getByText("À vista")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Nome"), "30/60/90");
    await userEvent.clear(screen.getByLabelText("Parcelas"));
    await userEvent.type(screen.getByLabelText("Parcelas"), "3");
    await userEvent.clear(screen.getByLabelText("Primeiro vencimento (dias)"));
    await userEvent.type(screen.getByLabelText("Primeiro vencimento (dias)"), "30");
    await userEvent.clear(screen.getByLabelText("Intervalo entre parcelas (dias)"));
    await userEvent.type(screen.getByLabelText("Intervalo entre parcelas (dias)"), "30");

    expect(screen.getByText("30/60/90 dias")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar condição de pagamento" }));
    await waitFor(() => expect(formas.criarCondicaoDePagamento).toHaveBeenCalledOnce());
    expect(formas.criarCondicaoDePagamento.mock.calls[0]?.[0]).toEqual({ nome: "30/60/90", numeroDeParcelas: 3, primeiroVencimentoEmDias: 30, intervaloEmDias: 30, versao: null });
  });
});

describe("meio de pagamento", () => {
  const credito = (extra: Partial<MeioCompleto> = {}): MeioCompleto => ({
    id: "m1",
    nome: "Crédito Stone",
    tipo: "CartaoDeCredito",
    aceitaParcelas: true,
    quemPagaATaxa: "Empresa",
    aguardaConciliacao: true,
    contaBancariaId: "c1",
    contaBancaria: "Itaú PJ",
    prazoEmDiasUteis: 1,
    modo: "TudoJunto",
    operadoraId: null,
    operadora: null,
    taxas: [
      { bandeira: "Visa", parcelas: 1, taxaPercentual: 3.2 },
      { bandeira: "Qualquer", parcelas: 1, taxaPercentual: 3.1 },
    ],
    ativo: true,
    versao: 5,
    ...extra,
  });

  const abrirNovo = () =>
    render(
      <Provedores rota="financeiro/meios-de-pagamento/novo">
        <MeioFormulario />
      </Provedores>,
    );
  const abrirEdicao = () =>
    render(
      <Provedores rota="financeiro/meios-de-pagamento/m1/editar">
        <MeioFormulario id="m1" editar />
      </Provedores>,
    );
  const escolherTipo = async (rotulo: string) => {
    await userEvent.click(screen.getByLabelText("Tipo"));
    await userEvent.click(await screen.findByRole("option", { name: rotulo }));
  };

  it("um meio novo de dinheiro é sempre à vista e não tem tabela de taxas nem pergunta quem paga a taxa", async () => {
    abrirNovo();

    expect(screen.getByLabelText("Nome")).toBeInTheDocument();
    expect(screen.getByText("Sempre à vista.")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Aceita parcelas" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Quem paga a taxa")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Aguarda conciliação bancária" })).not.toBeChecked();
    expect(screen.getByLabelText("Recebe em (dias úteis)")).toHaveValue("0");
  });

  it("escolher cartão de crédito num meio novo aplica o padrão do tipo e mostra a tabela de taxas por parcelas", async () => {
    abrirNovo();
    await escolherTipo("Cartão de crédito");

    expect(await screen.findByRole("checkbox", { name: "Aceita parcelas" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Aguarda conciliação bancária" })).toBeChecked();
    expect(screen.getByLabelText("Recebe em (dias úteis)")).toHaveValue("1");
    expect(screen.getByLabelText("Quem paga a taxa")).toBeInTheDocument();
    expect(screen.getByLabelText("Venda parcelada cai")).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "À vista" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "12x" })).toBeInTheDocument();
    expect(screen.getByLabelText("3x, Visa (%)")).toBeInTheDocument();
  });

  it("o débito tem uma linha só na tabela e nunca parcelas", async () => {
    abrirNovo();
    await escolherTipo("Cartão de débito");

    expect(await screen.findByRole("rowheader", { name: "Débito" })).toBeInTheDocument();
    expect(screen.queryByRole("rowheader", { name: "2x" })).not.toBeInTheDocument();
    expect(screen.getByText("Sempre à vista.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Aguarda conciliação bancária" })).toBeChecked();
  });

  it("trocar para um tipo sem tabela esconde as taxas", async () => {
    abrirNovo();
    await escolherTipo("Cartão de crédito");
    await screen.findByRole("rowheader", { name: "À vista" });
    await escolherTipo("PIX");

    await waitFor(() => expect(screen.queryByRole("table")).not.toBeInTheDocument());
    expect(screen.getByRole("checkbox", { name: "Aguarda conciliação bancária" })).not.toBeChecked();
  });

  it("cria um crédito com as taxas digitadas e envia só o que foi preenchido", async () => {
    meios.criarMeio.mockResolvedValue({ ok: true, registro: credito() });
    abrirNovo();

    await userEvent.type(screen.getByLabelText("Nome"), "Crédito Stone");
    await escolherTipo("Cartão de crédito");
    await userEvent.type(await screen.findByLabelText("À vista, Visa (%)"), "3,1");
    await userEvent.type(screen.getByLabelText("3x, Visa (%)"), "4.5");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar meio de pagamento" }));

    await waitFor(() => expect(meios.criarMeio).toHaveBeenCalledOnce());
    const pedido = meios.criarMeio.mock.calls[0]?.[0];
    expect(pedido).toMatchObject({ nome: "Crédito Stone", tipo: "CartaoDeCredito", aceitaParcelas: true, aguardaConciliacao: true, prazoEmDiasUteis: 1, contaBancariaId: null, versao: null });
    expect(pedido.taxas).toHaveLength(2);
    expect(pedido.taxas).toEqual(
      expect.arrayContaining([
        { bandeira: "Visa", parcelas: 1, taxaPercentual: 3.1 },
        { bandeira: "Visa", parcelas: 3, taxaPercentual: 4.5 },
      ]),
    );
  });

  it("recusa nome curto e percentual acima de 100 sem chamar o servidor", async () => {
    abrirNovo();
    await userEvent.type(screen.getByLabelText("Nome"), "A");
    await escolherTipo("Cartão de crédito");
    await userEvent.type(await screen.findByLabelText("À vista, Visa (%)"), "101");
    await userEvent.click(screen.getByRole("button", { name: "Cadastrar meio de pagamento" }));

    // Toda validação sai como toast (uma vez cada), nunca como texto solto ao lado do campo.
    await waitFor(() => expect(screen.getAllByText("Informe o nome (mínimo 2 letras).")).toHaveLength(1));
    await waitFor(() => expect(screen.getAllByText("O percentual vai de 0 a 100.")).toHaveLength(1));
    expect(meios.criarMeio).not.toHaveBeenCalled();
  });

  it("a edição carrega o meio, mostra as taxas e envia a versão que foi carregada", async () => {
    meios.obterMeio.mockResolvedValue({ registro: credito(), status: 200 });
    meios.atualizarMeio.mockResolvedValue({ ok: true, registro: credito({ versao: 6 }) });
    abrirEdicao();

    const visa = await screen.findByLabelText("À vista, Visa (%)");
    expect(visa).toHaveValue("3,2");
    // "Qualquer bandeira" não tem coluna, mas a taxa que já estava salva nela é mantida no envio (abaixo).
    expect(screen.queryByLabelText("À vista, Qualquer bandeira (%)")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Crédito Stone");

    await userEvent.clear(visa);
    await userEvent.type(visa, "3,5");
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(meios.atualizarMeio).toHaveBeenCalledOnce());
    const [id, pedido] = meios.atualizarMeio.mock.calls[0]!;
    expect(id).toBe("m1");
    expect(pedido).toMatchObject({ versao: 5, contaBancariaId: "c1" });
    expect(pedido.taxas).toEqual(expect.arrayContaining([{ bandeira: "Visa", parcelas: 1, taxaPercentual: 3.5 }, { bandeira: "Qualquer", parcelas: 1, taxaPercentual: 3.1 }]));
  });

  it("copiar uma coluna e preencher outra poupam digitação", async () => {
    meios.obterMeio.mockResolvedValue({ registro: credito(), status: 200 });
    abrirEdicao();

    await screen.findByLabelText("À vista, Visa (%)");

    // Copiar Visa → Mastercard (as bandeiras iniciais dos seletores).
    await userEvent.click(screen.getByRole("button", { name: "Copiar" }));
    expect(screen.getByLabelText("À vista, Mastercard (%)")).toHaveValue("3,2");

    // Preencher a coluna que o seletor mostra de início (Visa) com 2,5.
    await userEvent.type(screen.getByLabelText("Percentual para preencher"), "2,5");
    await userEvent.click(screen.getByRole("button", { name: "Preencher" }));
    expect(screen.getByLabelText("6x, Visa (%)")).toHaveValue("2,5");
    expect(screen.getByLabelText("À vista, Visa (%)")).toHaveValue("2,5");
  });

  it("os atalhos não oferecem \"Qualquer bandeira\" e o Hipercard só aparece em \"mostrar todas\"", async () => {
    meios.obterMeio.mockResolvedValue({ registro: credito(), status: 200 });
    abrirEdicao();
    await screen.findByLabelText("À vista, Visa (%)");

    expect(screen.queryByLabelText("À vista, Hipercard (%)")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "Preencher a bandeira" }));
    expect(screen.queryByRole("option", { name: /Qualquer bandeira/ })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: "Mostrar todas as bandeiras" }));
    expect(screen.getByLabelText("À vista, Hipercard (%)")).toBeInTheDocument();
  });

  it("a consulta mostra as taxas sem os atalhos de preenchimento", async () => {
    meios.obterMeio.mockResolvedValue({ registro: credito(), status: 200 });
    render(
      <Provedores rota="financeiro/meios-de-pagamento/m1">
        <MeioFormulario id="m1" />
      </Provedores>,
    );

    expect(await screen.findByLabelText("À vista, Visa (%)")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Copiar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preencher" })).not.toBeInTheDocument();
  });

  it("a lista vazia oferece criar os meios mais comuns e recarrega depois", async () => {
    meios.carregarMeios.mockResolvedValueOnce({ itens: [], total: 0 });
    meios.carregarMeios.mockResolvedValueOnce({ itens: [{ id: "m1", nome: "Dinheiro", tipo: "Dinheiro", contaBancaria: null, aceitaParcelas: false, ativo: true }], total: 1 });
    meios.criarMeiosComuns.mockResolvedValue(4);
    render(
      <Provedores rota="financeiro/meios-de-pagamento">
        <MeiosLista />
      </Provedores>,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Criar os meios mais comuns" }));
    await waitFor(() => expect(meios.criarMeiosComuns).toHaveBeenCalledOnce());
    // "Dinheiro" aparece no nome e no tipo.
    expect((await screen.findAllByText("Dinheiro")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Criar os meios mais comuns" })).not.toBeInTheDocument();
  });

  it("a lista com meios mostra o tipo e não oferece criar os comuns", async () => {
    meios.carregarMeios.mockResolvedValue({
      itens: [
        { id: "m1", nome: "Crédito Stone", tipo: "CartaoDeCredito", contaBancaria: "Itaú PJ", aceitaParcelas: true, ativo: true },
        { id: "m2", nome: "Dinheiro", tipo: "Dinheiro", contaBancaria: null, aceitaParcelas: false, ativo: true },
      ],
      total: 2,
    });
    render(
      <Provedores rota="financeiro/meios-de-pagamento">
        <MeiosLista />
      </Provedores>,
    );

    expect(await screen.findByText("Crédito Stone")).toBeInTheDocument();
    expect(screen.getByText("Cartão de crédito")).toBeInTheDocument();
    expect(screen.getByText("Aceita")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Criar os meios mais comuns" })).not.toBeInTheDocument();
  });
});

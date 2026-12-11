// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { ContaAPagar, ContaAReceber } from "@/features/financeiro/titulos/api";

const titulos = vi.hoisted(() => ({
  baixarTitulo: vi.fn(),
  estornarBaixa: vi.fn(),
  carregarTotais: vi.fn(),
  carregarBaixas: vi.fn(),
  lancarContaAPagar: vi.fn(),
  lancarContaAReceber: vi.fn(),
  cancelarTitulo: vi.fn(),
  substituirTitulos: vi.fn(),
  carregarContasAReceber: vi.fn(),
  carregarContasAPagar: vi.fn(),
  carregarClientesParaTitulo: vi.fn(),
  carregarRevendedoresParaTitulo: vi.fn(),
  carregarFornecedoresParaTitulo: vi.fn(),
  carregarCondicoesParaTitulo: vi.fn(),
}));
const contas = vi.hoisted(() => ({ carregarContasBancarias: vi.fn() }));
const meios = vi.hoisted(() => ({ carregarMeios: vi.fn() }));
const operadoras = vi.hoisted(() => ({ carregarOperadoras: vi.fn() }));
const categorias = vi.hoisted(() => ({ obterArvoreDeCategoriasFinanceiras: vi.fn() }));
const extrato = vi.hoisted(() => ({ carregarSaldos: vi.fn(), transferirEntreContas: vi.fn(), ajustarConta: vi.fn(), carregarExtrato: vi.fn() }));

vi.mock("@/features/financeiro/titulos/api", () => titulos);
vi.mock("@/features/financeiro/contas/api", () => contas);
vi.mock("@/features/financeiro/meios/api", () => meios);
vi.mock("@/features/financeiro/operadoras/api", () => operadoras);
vi.mock("@/features/financeiro/categorias/api", () => categorias);
vi.mock("@/features/financeiro/extrato/api", () => extrato);

const { BaixarTitulo } = await import("@/features/financeiro/titulos/BaixarTitulo");
const { NovoTitulo } = await import("@/features/financeiro/titulos/NovoTitulo");
const { SaldosDasContas } = await import("@/features/financeiro/extrato/SaldosDasContas");
const { SubstituirTitulos } = await import("@/features/financeiro/titulos/SubstituirTitulos");

const vazia = { itens: [], total: 0 };

function aReceber(): ContaAReceber {
  return {
    id: "t1", numero: 1, referencia: "CR-0001", descricao: "Venda 12", parcela: 1, totalDeParcelas: 1, vencimento: "2026-11-20", valor: 100, valorBaixado: 0, saldo: 100,
    status: "Aberto", atrasado: false, clienteId: "cl1", revendedorId: null, operadoraId: null, pessoa: "Ana", categoriaFinanceiraId: null, categoria: null, meioDePagamentoId: "m1", meioDePagamento: "Crédito Stone",
    bandeira: "Visa", parcelasNoCartao: 3, taxaPercentual: 2, valorLiquidoPrevisto: 98, origemTipo: null, origemId: null, observacao: null,
    substituicaoId: null, substituicaoReferencia: null, substituicaoDeOrigemId: null, substituicaoDeOrigemReferencia: null,
  pagador: "Ana",
  troco: 0,
  };
}

function aPagar(): ContaAPagar {
  return {
    id: "t2", numero: 1, referencia: "CP-0001", descricao: "Aluguel", parcela: 1, totalDeParcelas: 1, vencimento: "2026-11-20", valor: 500, valorBaixado: 0, saldo: 500,
    status: "Aberto", atrasado: false, fornecedorId: null, fornecedor: null, categoriaFinanceiraId: "ca1", categoria: "Aluguel", origemTipo: null, origemId: null, observacao: null,
  };
}

function Tela({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}

beforeEach(() => {
  for (const f of [...Object.values(titulos), ...Object.values(contas), ...Object.values(meios), ...Object.values(operadoras), ...Object.values(categorias), ...Object.values(extrato)]) f.mockReset();
  for (const f of [titulos.carregarClientesParaTitulo, titulos.carregarRevendedoresParaTitulo, titulos.carregarFornecedoresParaTitulo, titulos.carregarCondicoesParaTitulo]) f.mockResolvedValue(vazia);
  titulos.carregarBaixas.mockResolvedValue([]);
  operadoras.carregarOperadoras.mockResolvedValue({ itens: [{ id: "o1", nome: "Stone", ativo: true }], total: 1 });
  contas.carregarContasBancarias.mockResolvedValue({ itens: [{ id: "c1", nome: "Itaú PJ", tipo: "ContaCorrente", ativo: true }], total: 1 });
  meios.carregarMeios.mockResolvedValue({
    itens: [
      { id: "m1", nome: "Crédito Stone", tipo: "CartaoDeCredito", aceitaParcelas: true, ativo: true },
      { id: "m2", nome: "PIX", tipo: "Pix", aceitaParcelas: false, ativo: true },
      { id: "m3", nome: "Dinheiro", tipo: "Dinheiro", aceitaParcelas: false, ativo: true },
    ],
    total: 3,
  });
  categorias.obterArvoreDeCategoriasFinanceiras.mockResolvedValue([
    { id: "ca1", nome: "Aluguel", natureza: "Despesa", caminho: "Despesas › Aluguel", nivel: 1, parentId: null, ativo: true, encontrada: true },
    { id: "ca2", nome: "Vendas", natureza: "Receita", caminho: "Receitas › Vendas", nivel: 1, parentId: null, ativo: true, encontrada: true },
  ]);
});

describe("baixa de título", () => {
  async function abrirRecebimento(aoBaixado = vi.fn()) {
    render(
      <Tela>
        <BaixarTitulo lado="receber" titulo={aReceber()} aoFechar={vi.fn()} aoBaixado={aoBaixado} />
      </Tela>,
    );
    await userEvent.click(screen.getByLabelText("Conta que recebe"));
    await userEvent.click(await screen.findByRole("option", { name: "Itaú PJ" }));
    return aoBaixado;
  }

  it("mostra o que entra na conta já sem a taxa do cartão copiada no título", async () => {
    await abrirRecebimento();
    expect(screen.getByText(/Entra na conta/)).toHaveTextContent("R$ 98,00");
    expect(screen.getByText(/já descontada a taxa do cartão, R\$ 2,00/)).toBeInTheDocument();
  });

  it("recebe o saldo inteiro: a taxa vai vazia (o servidor usa a do título) e a lista se atualiza", async () => {
    titulos.baixarTitulo.mockResolvedValue({ ok: true, registro: aReceber() });
    const aoBaixado = await abrirRecebimento();

    await userEvent.click(screen.getByRole("button", { name: "Receber" }));

    await waitFor(() => expect(titulos.baixarTitulo).toHaveBeenCalledOnce());
    expect(titulos.baixarTitulo).toHaveBeenCalledWith("receber", "t1", expect.objectContaining({ valor: "100.00", juros: "0.00", multa: "0.00", desconto: "0.00", taxa: null, contaBancariaId: "c1", meioDePagamentoId: null }));
    expect(aoBaixado).toHaveBeenCalledOnce();
  });

  it("não deixa baixar mais que o saldo", async () => {
    await abrirRecebimento();
    await userEvent.type(screen.getByLabelText("Valor recebido"), "150");
    const botao = screen.getByRole("button", { name: "Receber" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(botao);
    expect(titulos.baixarTitulo).not.toHaveBeenCalled();
  });

  it("em dinheiro, o valor a mais vira troco e o título abate só o saldo", async () => {
    titulos.baixarTitulo.mockResolvedValue({ ok: true, registro: aReceber() });
    await abrirRecebimento();
    await userEvent.click(screen.getByLabelText("Meio (opcional)"));
    await userEvent.click(await screen.findByRole("option", { name: "Dinheiro" }));
    const campo = screen.getByLabelText("Valor recebido");
    await userEvent.clear(campo);
    await userEvent.type(campo, "150");

    expect(screen.getByText(/Troco:/)).toHaveTextContent("R$ 50,00");
    await userEvent.click(screen.getByRole("button", { name: "Receber" }));
    expect(titulos.baixarTitulo).toHaveBeenCalledWith("receber", "t1", expect.objectContaining({ valor: "100.00", troco: "50.00" }));
  });

  it("a recusa do servidor aparece como aviso e o diálogo continua aberto", async () => {
    titulos.baixarTitulo.mockResolvedValue({ ok: false, erro: "A baixa passa do saldo do título (R$ 40,00)." });
    const aoBaixado = await abrirRecebimento();

    await userEvent.click(screen.getByRole("button", { name: "Receber" }));

    expect(await screen.findByText("A baixa passa do saldo do título (R$ 40,00).")).toBeInTheDocument();
    expect(aoBaixado).not.toHaveBeenCalled();
  });

  it("no pagamento não há taxa da operadora", async () => {
    render(
      <Tela>
        <BaixarTitulo lado="pagar" titulo={aPagar()} aoFechar={vi.fn()} aoBaixado={vi.fn()} />
      </Tela>,
    );
    expect(screen.queryByLabelText("Taxa da operadora")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Valor pago")).toBeInTheDocument();
  });
});

describe("estorno de baixa", () => {
  const baixa = { id: "b1", data: "2026-11-16", valor: 40, juros: 0, multa: 0, desconto: 0, taxa: 0, valorMovimentado: 40, contaBancariaId: "c1", conta: "Itaú PJ", meioDePagamentoId: null, meioDePagamento: null, observacao: null, estornadaEm: null, motivoDoEstorno: null };

  async function abrir(aoBaixado = vi.fn()) {
    titulos.carregarBaixas.mockResolvedValue([baixa, { ...baixa, id: "b0", valor: 10, estornadaEm: "2026-11-17", motivoDoEstorno: "Errada" }]);
    render(
      <Tela>
        <BaixarTitulo lado="receber" titulo={{ ...aReceber(), valorBaixado: 40, saldo: 60, status: "Parcial" }} aoFechar={vi.fn()} aoBaixado={aoBaixado} />
      </Tela>,
    );
    return aoBaixado;
  }

  it("só a baixa que ainda vale tem o botão de estornar; a estornada mostra quando", async () => {
    await abrir();
    expect(await screen.findByRole("button", { name: /Estornar a baixa de/ })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Estornar a baixa de/ })).toHaveLength(1);
    expect(screen.getByText(/Estornada em/)).toBeInTheDocument();
  });

  it("exige o motivo e estorna: o título volta a dever o valor e a lista se atualiza", async () => {
    titulos.estornarBaixa.mockResolvedValue({ ok: true, registro: aReceber() });
    const aoBaixado = await abrir();

    await userEvent.click(await screen.findByRole("button", { name: /Estornar a baixa de/ }));
    const confirmar = await screen.findByRole("button", { name: "Estornar baixa" });
    expect(confirmar).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(screen.getByLabelText("Motivo"), "Conta errada");
    await userEvent.click(screen.getByRole("button", { name: "Estornar baixa" }));

    await waitFor(() => expect(titulos.estornarBaixa).toHaveBeenCalledWith("receber", "t1", "b1", "Conta errada"));
    expect(aoBaixado).toHaveBeenCalledOnce();
  });

  it("a recusa do servidor aparece como aviso e a lista não se atualiza", async () => {
    titulos.estornarBaixa.mockResolvedValue({ ok: false, erro: "Esta baixa já foi estornada." });
    const aoBaixado = await abrir();

    await userEvent.click(await screen.findByRole("button", { name: /Estornar a baixa de/ }));
    await userEvent.type(await screen.findByLabelText("Motivo"), "Tentativa");
    await userEvent.click(screen.getByRole("button", { name: "Estornar baixa" }));

    expect(await screen.findByText("Esta baixa já foi estornada.")).toBeInTheDocument();
    expect(aoBaixado).not.toHaveBeenCalled();
  });
});

describe("lançamento de título", () => {
  it("conta a pagar sem fornecedor, com categoria de despesa, vai com vencimento e uma parcela", async () => {
    titulos.lancarContaAPagar.mockResolvedValue({ ok: true, registro: [aPagar()] });
    const aoLancado = vi.fn();
    render(
      <Tela>
        <NovoTitulo lado="pagar" aoFechar={vi.fn()} aoLancado={aoLancado} />
      </Tela>,
    );

    await userEvent.type(screen.getByLabelText("Descrição"), "Aluguel de novembro");
    await userEvent.type(screen.getByLabelText("Valor total"), "500");
    await userEvent.click(screen.getByLabelText("Categoria"));
    // Só as categorias de despesa aparecem no que se paga.
    expect(screen.queryByRole("option", { name: /Vendas/ })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("option", { name: /Aluguel/ }));
    await userEvent.click(screen.getByRole("button", { name: "Lançar" }));

    await waitFor(() => expect(titulos.lancarContaAPagar).toHaveBeenCalledOnce());
    expect(titulos.lancarContaAPagar.mock.calls[0]?.[0]).toMatchObject({
      fornecedorId: null,
      descricao: "Aluguel de novembro",
      valor: "500.00",
      parcelas: 1,
      condicaoDePagamentoId: null,
      categoriaFinanceiraId: "ca1",
    });
    expect(aoLancado).toHaveBeenCalledOnce();
  });

  it("conta a pagar exige categoria", async () => {
    render(
      <Tela>
        <NovoTitulo lado="pagar" aoFechar={vi.fn()} aoLancado={vi.fn()} />
      </Tela>,
    );
    await userEvent.type(screen.getByLabelText("Descrição"), "Luz");
    await userEvent.type(screen.getByLabelText("Valor total"), "80");
    expect(screen.getByRole("button", { name: "Lançar" })).toHaveAttribute("aria-disabled", "true");
  });

  it("a conta a receber só pergunta as parcelas se o meio aceita parcelar", async () => {
    render(
      <Tela>
        <NovoTitulo lado="receber" aoFechar={vi.fn()} aoLancado={vi.fn()} />
      </Tela>,
    );
    expect(screen.queryByLabelText("Parcelas")).not.toBeInTheDocument();

    await userEvent.click(screen.getByLabelText("Meio de pagamento"));
    await userEvent.click(await screen.findByRole("option", { name: "PIX" }));
    expect(screen.queryByLabelText("Parcelas")).not.toBeInTheDocument();

    await userEvent.click(screen.getByLabelText("Meio de pagamento"));
    await userEvent.click(await screen.findByRole("option", { name: "Crédito Stone" }));
    const parcelas = await screen.findByLabelText("Parcelas");
    await userEvent.clear(parcelas);
    await userEvent.type(parcelas, "3");
    expect(screen.getByLabelText("Bandeira")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lançar 3 parcelas" })).toBeInTheDocument();
  });

  it("a conta a receber pede o cliente (ou o revendedor)", async () => {
    render(
      <Tela>
        <NovoTitulo lado="receber" aoFechar={vi.fn()} aoLancado={vi.fn()} />
      </Tela>,
    );
    await userEvent.type(screen.getByLabelText("Descrição"), "Venda");
    await userEvent.type(screen.getByLabelText("Valor total"), "50");
    expect(screen.getByRole("button", { name: "Lançar" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("button", { name: "Revendedor" }));
    expect(screen.getByLabelText("Revendedor")).toBeInTheDocument();
  });
});

describe("saldo das contas", () => {
  const saldos = [
    { contaBancariaId: "c1", nome: "Caixa", tipo: "Caixa", saldoInicial: 100, movimento: 50, saldo: 150, ativo: true },
    { contaBancariaId: "c2", nome: "Itaú PJ", tipo: "ContaCorrente", saldoInicial: 0, movimento: -20, saldo: -20, ativo: true },
    { contaBancariaId: "c3", nome: "Conta antiga", tipo: "ContaCorrente", saldoInicial: 999, movimento: 0, saldo: 999, ativo: false },
  ];

  it("soma só as contas ativas", async () => {
    extrato.carregarSaldos.mockResolvedValue(saldos);
    render(
      <Tela>
        <SaldosDasContas />
      </Tela>,
    );
    expect(await screen.findByText("Caixa")).toBeInTheDocument();
    expect(screen.getByText(/Total nas contas ativas/)).toHaveTextContent("R$ 130,00");
  });

  it("não transfere da conta para ela mesma", async () => {
    extrato.carregarSaldos.mockResolvedValue(saldos);
    render(
      <Tela>
        <SaldosDasContas />
      </Tela>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Transferir entre contas" }));
    for (const rotulo of ["Sai da conta", "Entra na conta"]) {
      await userEvent.click(screen.getByLabelText(rotulo));
      await userEvent.click(await screen.findByRole("option", { name: "Caixa" }));
    }
    await userEvent.type(screen.getByLabelText("Valor"), "10");

    expect(screen.getByRole("button", { name: "Transferir" })).toHaveAttribute("aria-disabled", "true");
  });

  it("o ajuste que tira do saldo vai com sinal negativo e motivo", async () => {
    extrato.carregarSaldos.mockResolvedValue(saldos);
    extrato.ajustarConta.mockResolvedValue({ ok: true });
    render(
      <Tela>
        <SaldosDasContas />
      </Tela>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Ajustar o saldo de Caixa" }));
    await userEvent.click(screen.getByRole("button", { name: "Tira do saldo" }));
    await userEvent.type(screen.getByLabelText("Valor"), "5,5");
    await userEvent.type(screen.getByLabelText("Motivo"), "Diferença na contagem");
    await userEvent.click(screen.getByRole("button", { name: "Ajustar" }));

    await waitFor(() => expect(extrato.ajustarConta).toHaveBeenCalledOnce());
    expect(extrato.ajustarConta.mock.calls[0]?.[0]).toMatchObject({ contaBancariaId: "c1", valor: "-5.50", motivo: "Diferença na contagem" });
  });
});

describe("substituição de títulos", () => {
  const parcela = (id: string, numero: number, valor: number, vencimento: string): ContaAReceber => ({ ...aReceber(), id, numero, referencia: `CR-000${numero}`, valor, saldo: valor, vencimento });

  it("troca três títulos do cliente por dois e manda a diferença como juros", async () => {
    titulos.substituirTitulos.mockResolvedValue({ ok: true, registro: { referencia: "SUB-000001" } });
    const aoSubstituido = vi.fn();
    render(
      <Tela>
        <SubstituirTitulos titulos={[parcela("a", 1, 100, "2026-12-01"), parcela("b", 2, 100, "2026-12-10"), parcela("c", 3, 100, "2026-12-20")]} aoFechar={vi.fn()} aoSubstituido={aoSubstituido} />
      </Tela>,
    );

    expect(screen.getByRole("region", { name: "Antes" })).toHaveTextContent("CR-0001");
    expect(screen.getByRole("region", { name: "Antes" })).toHaveTextContent("R$ 300,00");
    // Começa com um título só, com o saldo todo e o vencimento do mais antigo; digitar 2 em Parcelas divide em duas partes.
    expect(screen.getByLabelText("Valor do título novo 1")).toHaveValue("R$ 300,00");
    await userEvent.clear(screen.getByLabelText("Parcelas"));
    await userEvent.type(screen.getByLabelText("Parcelas"), "2");
    expect(screen.getByLabelText("Valor do título novo 2")).toHaveValue("R$ 150,00");
    expect(screen.queryByText(/Juros|Desconto/)).toBeNull();

    await userEvent.click(screen.getByLabelText("Valor do título novo 2"));
    await userEvent.keyboard("{Control>}a{/Control}160");
    expect(screen.getByText("Juros R$ 10,00")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Substituir" }));

    await waitFor(() => expect(titulos.substituirTitulos).toHaveBeenCalledOnce());
    expect(titulos.substituirTitulos.mock.calls[0]?.[0]).toMatchObject({
      titulosIds: ["a", "b", "c"],
      novos: [
        { valor: "150.00", vencimento: "2026-12-01" },
        { valor: "160.00", vencimento: "2027-01-01" },
      ],
      operadoraId: null,
    });
    expect(aoSubstituido).toHaveBeenCalledOnce();
  });

  it("não deixa substituir títulos de pessoas diferentes nem título novo sem valor", async () => {
    const outro = { ...parcela("b", 2, 50, "2026-12-10"), clienteId: "cl2", pessoa: "Bia" };
    render(
      <Tela>
        <SubstituirTitulos titulos={[parcela("a", 1, 100, "2026-12-01"), outro]} aoFechar={vi.fn()} aoSubstituido={vi.fn()} />
      </Tela>,
    );

    const botao = screen.getByRole("button", { name: "Substituir" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(botao);
    expect(titulos.substituirTitulos).not.toHaveBeenCalled();
  });
});

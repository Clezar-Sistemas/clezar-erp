// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { Compra } from "@/features/compras/registros/api";

const api = vi.hoisted(() => ({
  carregarCompras: vi.fn(),
  obterCompra: vi.fn(),
  registrarCompra: vi.fn(),
  cancelarCompra: vi.fn(),
  carregarFornecedoresParaCompra: vi.fn(),
  carregarContasParaCompra: vi.fn(),
  carregarMeiosParaCompra: vi.fn(),
  carregarCategoriasDeDespesa: vi.fn(),
  carregarResumoDoFornecedor: vi.fn(),
  carregarComprasPorFornecedor: vi.fn(),
}));
const condicoes = vi.hoisted(() => ({ carregarCondicoesDePagamento: vi.fn() }));

vi.mock("@/features/compras/registros/api", () => api);
vi.mock("@/features/compras/condicoes/api", () => condicoes);

const { NovaCompra } = await import("@/features/compras/registros/NovaCompra");
const { DetalheDaCompra } = await import("@/features/compras/registros/DetalheDaCompra");
const { TotaisDasCompras } = await import("@/features/compras/registros/TotaisDasCompras");

function Tela({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}

function umaCompra(sobre: Partial<Compra> = {}): Compra {
  return {
    id: "c1", numero: 1, referencia: "CMP-000001", data: "2026-11-16", fornecedorId: "f1", fornecedor: "Tecidos Alfa", documentoDoFornecedor: "NF 123", condicaoDePagamentoId: "cp1",
    condicaoDePagamento: "30/60/90", categoriaFinanceiraId: "ca1", categoria: "Insumos", subtotal: 135, desconto: 15, frete: 10, total: 130, observacao: null, status: "Registrada",
    canceladaEm: null, motivoDoCancelamento: null,
    itens: [{ id: "i1", ordem: 1, descricao: "Malha", unidade: "kg", quantidade: 10, valorUnitario: 12.5, total: 125 }],
    parcelas: [{ id: "p1", referencia: "CP-000001", parcela: 1, vencimento: "2026-12-16", valor: 130, saldo: 130, status: "Aberto" }],
    ...sobre,
  };
}

const vazia = { itens: [], total: 0 };

beforeEach(() => {
  for (const f of [...Object.values(api), ...Object.values(condicoes)]) f.mockReset();
  api.carregarFornecedoresParaCompra.mockResolvedValue({ itens: [{ id: "f1", nome: "Tecidos Alfa", ativo: true }], total: 1 });
  api.carregarContasParaCompra.mockResolvedValue({ itens: [{ id: "cb1", nome: "Caixa", ativo: true }], total: 1 });
  api.carregarMeiosParaCompra.mockResolvedValue(vazia);
  api.carregarCategoriasDeDespesa.mockResolvedValue([{ valor: "ca1", rotulo: "Despesas › Insumos" }]);
  condicoes.carregarCondicoesDePagamento.mockResolvedValue({
    itens: [
      { id: "cp1", nome: "30/60/90", numeroDeParcelas: 3, primeiroVencimentoEmDias: 30, intervaloEmDias: 30, ativo: true },
      { id: "cp0", nome: "À vista", numeroDeParcelas: 1, primeiroVencimentoEmDias: 0, intervaloEmDias: 0, ativo: true },
    ],
    total: 2,
  });
});

async function escolher(rotulo: string, opcao: string) {
  await userEvent.click(screen.getByLabelText(rotulo));
  await userEvent.click(await screen.findByRole("option", { name: opcao }));
}

async function preencherOBasico() {
  await escolher("Fornecedor", "Tecidos Alfa");
  await escolher("Categoria", "Despesas › Insumos");
  await userEvent.type(screen.getByLabelText("Descrição do item 1"), "Malha");
  await userEvent.type(screen.getByLabelText("Quantidade do item 1"), "10");
  await userEvent.type(screen.getByLabelText("Valor unitário do item 1"), "12,5");
}

describe("nova compra", () => {
  it("registra com os itens, a condição e a categoria, e avisa a lista", async () => {
    api.registrarCompra.mockResolvedValue({ ok: true, registro: umaCompra() });
    const aoRegistrada = vi.fn();
    render(
      <Tela>
        <NovaCompra aberto aoFechar={vi.fn()} aoRegistrada={aoRegistrada} />
      </Tela>,
    );

    await preencherOBasico();
    await escolher("Condição de pagamento", "30/60/90");
    expect(screen.getByLabelText("Parcelas que serão geradas")).toHaveTextContent(/3 parcelas/);
    await userEvent.click(screen.getByRole("button", { name: "Registrar compra" }));

    await waitFor(() => expect(api.registrarCompra).toHaveBeenCalledOnce());
    expect(api.registrarCompra).toHaveBeenCalledWith(
      expect.objectContaining({
        fornecedorId: "f1",
        condicaoDePagamentoId: "cp1",
        categoriaFinanceiraId: "ca1",
        itens: [{ descricao: "Malha", unidade: "un", quantidade: 10, valorUnitario: 12.5 }],
        desconto: "0.00",
        frete: "0.00",
        pagarAgora: null,
      }),
    );
    expect(aoRegistrada).toHaveBeenCalledOnce();
  });

  it("mostra o total e a prévia das parcelas enquanto se digita", async () => {
    render(
      <Tela>
        <NovaCompra aberto aoFechar={vi.fn()} aoRegistrada={vi.fn()} />
      </Tela>,
    );

    await preencherOBasico();
    await escolher("Condição de pagamento", "30/60/90");

    expect(screen.getByText("R$ 125,00", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByLabelText("Parcelas que serão geradas")).toHaveTextContent("R$ 41,66");
    expect(screen.getByLabelText("Parcelas que serão geradas")).toHaveTextContent("R$ 41,68");
  });

  it("só oferece pagar na hora quando a condição é à vista", async () => {
    api.registrarCompra.mockResolvedValue({ ok: true, registro: umaCompra() });
    render(
      <Tela>
        <NovaCompra aberto aoFechar={vi.fn()} aoRegistrada={vi.fn()} />
      </Tela>,
    );

    await preencherOBasico();
    await escolher("Condição de pagamento", "30/60/90");
    expect(screen.queryByLabelText(/Já paguei/)).not.toBeInTheDocument();

    await escolher("Condição de pagamento", "À vista");
    await userEvent.click(screen.getByLabelText(/Já paguei/));
    const botao = screen.getByRole("button", { name: "Registrar e pagar" });
    expect(botao).toHaveAttribute("aria-disabled", "true");

    await escolher("Conta de onde saiu o dinheiro", "Caixa");
    await userEvent.click(screen.getByRole("button", { name: "Registrar e pagar" }));

    await waitFor(() => expect(api.registrarCompra).toHaveBeenCalledOnce());
    expect(api.registrarCompra).toHaveBeenCalledWith(expect.objectContaining({ pagarAgora: { contaBancariaId: "cb1", meioDePagamentoId: null } }));
  });

  it("não registra sem item, e Enter no último campo abre outra linha", async () => {
    render(
      <Tela>
        <NovaCompra aberto aoFechar={vi.fn()} aoRegistrada={vi.fn()} />
      </Tela>,
    );

    await escolher("Fornecedor", "Tecidos Alfa");
    expect(screen.getByRole("button", { name: "Registrar compra" })).toHaveAttribute("aria-disabled", "true");

    await userEvent.type(screen.getByLabelText("Valor unitário do item 1"), "3{Enter}");
    expect(screen.getByLabelText("Descrição do item 2")).toHaveFocus();
  });

  it("a recusa do servidor aparece como aviso e o diálogo continua aberto", async () => {
    api.registrarCompra.mockResolvedValue({ ok: false, erro: "Escolha uma categoria de despesa." });
    const aoRegistrada = vi.fn();
    render(
      <Tela>
        <NovaCompra aberto aoFechar={vi.fn()} aoRegistrada={aoRegistrada} />
      </Tela>,
    );

    await preencherOBasico();
    await escolher("Condição de pagamento", "30/60/90");
    await userEvent.click(screen.getByRole("button", { name: "Registrar compra" }));

    expect(await screen.findByText("Escolha uma categoria de despesa.")).toBeInTheDocument();
    expect(aoRegistrada).not.toHaveBeenCalled();
  });
});

describe("detalhe da compra", () => {
  it("mostra os itens e as parcelas, e cancela com o motivo", async () => {
    api.obterCompra.mockResolvedValue({ registro: umaCompra(), status: 200 });
    api.cancelarCompra.mockResolvedValue({ ok: true, registro: umaCompra({ status: "Cancelada", motivoDoCancelamento: "Pedido duplicado", canceladaEm: "2026-11-17" }) });
    const aoCancelada = vi.fn();
    render(
      <Tela>
        <DetalheDaCompra compraId="c1" aoFechar={vi.fn()} aoCancelada={aoCancelada} />
      </Tela>,
    );

    expect(await screen.findByText("CMP-000001 · Tecidos Alfa")).toBeInTheDocument();
    expect(screen.getByText("Malha")).toBeInTheDocument();
    expect(screen.getByText(/CP-000001/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Cancelar compra" }));
    const confirmar = screen.getAllByRole("button", { name: "Cancelar compra" }).at(-1)!;
    expect(confirmar).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(screen.getByLabelText("Motivo do cancelamento"), "Pedido duplicado");
    await userEvent.click(screen.getAllByRole("button", { name: "Cancelar compra" }).at(-1)!);

    await waitFor(() => expect(api.cancelarCompra).toHaveBeenCalledWith("c1", "Pedido duplicado"));
    expect(aoCancelada).toHaveBeenCalledOnce();
    expect(await screen.findByText(/Cancelada em 17\/11\/2026: Pedido duplicado/)).toBeInTheDocument();
  });

  it("compra cancelada não oferece cancelar de novo", async () => {
    api.obterCompra.mockResolvedValue({ registro: umaCompra({ status: "Cancelada", motivoDoCancelamento: "Erro", canceladaEm: "2026-11-17" }), status: 200 });
    render(
      <Tela>
        <DetalheDaCompra compraId="c1" aoFechar={vi.fn()} aoCancelada={vi.fn()} />
      </Tela>,
    );

    await screen.findByText("CMP-000001 · Tecidos Alfa");
    expect(screen.queryByRole("button", { name: "Cancelar compra" })).not.toBeInTheDocument();
  });

  it("a recusa do cancelamento (parcela paga) aparece como aviso", async () => {
    api.obterCompra.mockResolvedValue({ registro: umaCompra(), status: 200 });
    api.cancelarCompra.mockResolvedValue({ ok: false, erro: "Há parcela já paga ou com baixa. Estorne as baixas antes de cancelar." });
    render(
      <Tela>
        <DetalheDaCompra compraId="c1" aoFechar={vi.fn()} aoCancelada={vi.fn()} />
      </Tela>,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Cancelar compra" }));
    await userEvent.type(screen.getByLabelText("Motivo do cancelamento"), "Erro de digitação");
    await userEvent.click(screen.getAllByRole("button", { name: "Cancelar compra" }).at(-1)!);

    expect(await screen.findByText(/Estorne as baixas antes de cancelar/)).toBeInTheDocument();
  });
});

describe("totais da lista de compras", () => {
  it("mostra o comprado e o cancelado, com a quantidade de cada um", () => {
    render(<TotaisDasCompras totais={{ comprado: 180, registradas: 2, cancelado: 130, canceladas: 1 }} />);

    const totais = screen.getByLabelText("Totais da lista");
    expect(totais).toHaveTextContent("Comprado");
    expect(totais).toHaveTextContent("R$ 180,00");
    expect(totais).toHaveTextContent("2 compras");
    expect(totais).toHaveTextContent("R$ 130,00");
    expect(totais).toHaveTextContent("1 compra");
  });

  it("antes de carregar mostra zero", () => {
    render(<TotaisDasCompras totais={null} />);

    expect(screen.getByLabelText("Totais da lista")).toHaveTextContent("R$ 0,00");
  });
});

// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { AtalhosProvider } from "@/app/atalhos";
import type { TransacaoBancaria } from "@/features/financeiro/conciliacao/api";

const conciliacao = vi.hoisted(() => ({
  carregarTransacoes: vi.fn(),
  importarExtrato: vi.fn(),
  carregarSugestoes: vi.fn(),
  carregarCandidatos: vi.fn(),
  conciliar: vi.fn(),
  ignorarTransacao: vi.fn(),
  reabrirTransacao: vi.fn(),
  carregarBaixasExistentes: vi.fn(),
  vincularBaixas: vi.fn(),
  desfazerConciliacao: vi.fn(),
}));
const recorrentes = vi.hoisted(() => ({ gerarContasRecorrentes: vi.fn() }));
const consultas = vi.hoisted(() => ({ carregarFluxoDeCaixa: vi.fn(), carregarAgendaDoCartao: vi.fn(), carregarResultadoPorCategoria: vi.fn() }));
const contas = vi.hoisted(() => ({ carregarContasBancarias: vi.fn() }));

vi.mock("@/features/financeiro/conciliacao/api", () => conciliacao);
vi.mock("@/features/financeiro/consultas/api", () => consultas);
vi.mock("@/features/financeiro/recorrentes/api", () => recorrentes);
vi.mock("@/features/financeiro/contas/api", () => contas);

const { ConciliarTransacao } = await import("@/features/financeiro/conciliacao/ConciliarTransacao");
const { ImportarExtrato } = await import("@/features/financeiro/conciliacao/ImportarExtrato");
const { FluxoDeCaixa } = await import("@/features/financeiro/consultas/FluxoDeCaixa");
const { AgendaDoCartao } = await import("@/features/financeiro/consultas/AgendaDoCartao");
const { ResultadoPorCategoria } = await import("@/features/financeiro/consultas/ResultadoPorCategoria");
const { GerarContasRecorrentes } = await import("@/features/financeiro/recorrentes/GerarContasRecorrentes");
const { NavegacaoProvider } = await import("@/app/navegacao");

function transacao(sobre: Partial<TransacaoBancaria> = {}): TransacaoBancaria {
  return { id: "x1", contaBancariaId: "c1", conta: "Itaú PJ", data: "2026-11-16", valor: 294, descricao: "CRED STONE", fitid: "F1", status: "Pendente", motivo: null, resolvidaEm: null, ...sobre };
}

const candidato = (id: string, referencia: string, saldo: number, esperado: number) => ({ id, referencia, descricao: "Venda", pessoa: "Ana", vencimento: "2026-11-14", saldo, esperado, meioDePagamento: "Débito Stone" });

function Tela({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}

beforeEach(() => {
  for (const f of [...Object.values(conciliacao), ...Object.values(consultas), ...Object.values(contas), ...Object.values(recorrentes)]) f.mockReset();
  conciliacao.carregarBaixasExistentes.mockResolvedValue([]);
  contas.carregarContasBancarias.mockResolvedValue({ itens: [{ id: "c1", nome: "Itaú PJ", tipo: "ContaCorrente", ativo: true }], total: 1 });
});

describe("conciliar um lançamento do banco", () => {
  function abrir(aoConciliado = vi.fn()) {
    conciliacao.carregarSugestoes.mockResolvedValue([{ descricao: "Débito Stone · tudo até 14/11/2026 (2 títulos)", tituloIds: ["t1", "t2"], titulos: 2, esperado: 294, diferenca: 0 }]);
    conciliacao.carregarCandidatos.mockResolvedValue([candidato("t1", "CR-0001", 100, 98), candidato("t2", "CR-0002", 200, 196), candidato("t3", "CR-0003", 500, 500)]);
    render(
      <Tela>
        <ConciliarTransacao transacao={transacao()} aoFechar={vi.fn()} aoConciliado={aoConciliado} />
      </Tela>,
    );
    return aoConciliado;
  }

  it("a sugestão marca os títulos e mostra que a soma bate com o banco", async () => {
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Usar esta" }));

    expect(screen.getByLabelText("Marcar CR-0001")).toBeChecked();
    expect(screen.getByLabelText("Marcar CR-0002")).toBeChecked();
    expect(screen.getByLabelText("Marcar CR-0003")).not.toBeChecked();
    expect(screen.getByText(/Marcados:/)).toHaveTextContent("R$ 294,00");
    expect(screen.getByText(/Marcados:/)).not.toHaveTextContent("diferença");
  });

  it("avisa que a diferença para o banco vira taxa quando o banco pagou menos", async () => {
    abrir();
    await userEvent.click(await screen.findByLabelText("Marcar CR-0003"));
    await userEvent.click(screen.getByLabelText("Marcar CR-0001"));

    expect(screen.getByText(/a diferença de R\$ 304,00 vira taxa/)).toBeInTheDocument();
  });

  it("concilia os títulos marcados e atualiza a lista", async () => {
    conciliacao.conciliar.mockResolvedValue({ ok: true, registro: { transacaoId: "x1", baixas: 2, esperado: 294, movimentado: 294, ajuste: 0 } });
    const aoConciliado = abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Usar esta" }));

    await userEvent.click(screen.getByRole("button", { name: "Conciliar" }));

    await waitFor(() => expect(conciliacao.conciliar).toHaveBeenCalledWith("x1", expect.arrayContaining(["t1", "t2"])));
    expect(aoConciliado).toHaveBeenCalledOnce();
  });

  it("sem título marcado não concilia", async () => {
    abrir();
    const botao = await screen.findByRole("button", { name: "Conciliar" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(botao);
    expect(conciliacao.conciliar).not.toHaveBeenCalled();
  });

  it("a recusa do servidor aparece como aviso e a lista não se atualiza", async () => {
    conciliacao.conciliar.mockResolvedValue({ ok: false, erro: "Este lançamento já foi conciliado." });
    const aoConciliado = abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Usar esta" }));
    await userEvent.click(screen.getByRole("button", { name: "Conciliar" }));

    expect(await screen.findByText("Este lançamento já foi conciliado.")).toBeInTheDocument();
    expect(aoConciliado).not.toHaveBeenCalled();
  });
});

describe("importar extrato", () => {
  it("escolhe a conta e o arquivo e informa quantos lançamentos eram novos", async () => {
    conciliacao.importarExtrato.mockResolvedValue({ ok: true, registro: { id: "e1", novas: 3, repetidas: 2, transacoes: 5 } });
    const aoImportado = vi.fn();
    render(
      <Tela>
        <ImportarExtrato aberto aoFechar={vi.fn()} aoImportado={aoImportado} />
      </Tela>,
    );

    const botao = screen.getByRole("button", { name: "Importar" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByLabelText("Conta"));
    await userEvent.click(await screen.findByRole("option", { name: "Itaú PJ" }));
    const arquivo = new File(["<OFX></OFX>"], "extrato.ofx", { type: "application/x-ofx" });
    await userEvent.upload(screen.getByLabelText("Arquivo OFX"), arquivo);
    await userEvent.click(screen.getByRole("button", { name: "Importar" }));

    await waitFor(() => expect(conciliacao.importarExtrato).toHaveBeenCalledWith("c1", arquivo));
    expect(await screen.findByText("3 lançamentos importados; 2 já constavam.")).toBeInTheDocument();
    expect(aoImportado).toHaveBeenCalledOnce();
  });
});

describe("fluxo de caixa e agenda do cartão", () => {
  it("o fluxo mostra o resumo e só os dias com movimento, com o saldo acumulado", async () => {
    consultas.carregarFluxoDeCaixa.mockResolvedValue({
      ok: true,
      dados: {
        de: "2026-11-21", ate: "2026-11-23", saldoAtual: 1000, atrasadoAReceber: 60, atrasadoAPagar: 25, totalAReceber: 400, totalAPagar: 150, saldoProjetado: 1250,
        dias: [
          { data: "2026-11-21", aReceber: 0, aPagar: 0, saldo: 0, saldoAcumulado: 1000 },
          { data: "2026-11-22", aReceber: 400, aPagar: 150, saldo: 250, saldoAcumulado: 1250 },
        ],
      },
    });
    render(
      <Tela>
        <FluxoDeCaixa />
      </Tela>,
    );

    expect(await screen.findByText("Saldo projetado no fim")).toBeInTheDocument();
    const tabela = screen.getByRole("table");
    expect(within(tabela).getAllByRole("row")).toHaveLength(2);
    expect(within(tabela).getByText("R$ 1.250,00")).toBeInTheDocument();

    await userEvent.click(screen.getByLabelText("Mostrar os dias sem movimento"));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);
  });

  it("o motivo da recusa do período sai como aviso", async () => {
    consultas.carregarFluxoDeCaixa.mockResolvedValue({ ok: false, erro: "A data final não pode ser antes da inicial." });
    render(
      <Tela>
        <FluxoDeCaixa />
      </Tela>,
    );
    expect(await screen.findByText("A data final não pode ser antes da inicial.")).toBeInTheDocument();
  });

  it("a agenda do cartão mostra bruto, taxa e líquido por dia e meio", async () => {
    consultas.carregarAgendaDoCartao.mockResolvedValue({
      ok: true,
      dados: { de: "2026-11-21", ate: "2026-12-21", totalBruto: 300, totalTaxa: 6, totalLiquido: 294, dias: [{ data: "2026-11-24", meioDePagamentoId: "m1", meioDePagamento: "Débito Stone", titulos: 2, bruto: 300, taxa: 6, liquido: 294 }] },
    });
    render(
      <Tela>
        <AgendaDoCartao />
      </Tela>,
    );

    const linha = (await screen.findAllByRole("row"))[1]!;
    expect(within(linha).getByText("Débito Stone")).toBeInTheDocument();
    expect(within(linha).getByText("R$ 294,00")).toBeInTheDocument();
  });
});

describe("vincular baixas que já existem", () => {
  const baixa = (id: string, movimentado: number) => ({ baixaId: id, lado: "Receber", tituloId: `t-${id}`, referencia: `CR-${id}`, descricao: "Venda", pessoa: "Ana", data: "2026-11-15", movimentado });

  function abrir(aoConciliado = vi.fn()) {
    conciliacao.carregarSugestoes.mockResolvedValue([]);
    conciliacao.carregarCandidatos.mockResolvedValue([]);
    conciliacao.carregarBaixasExistentes.mockResolvedValue([baixa("b1", 100), baixa("b2", 194)]);
    render(
      <Tela>
        <ConciliarTransacao transacao={transacao()} aoFechar={vi.fn()} aoConciliado={aoConciliado} />
      </Tela>,
    );
    return aoConciliado;
  }

  it("só liga quando a soma das baixas marcadas bate com o valor do banco", async () => {
    conciliacao.vincularBaixas.mockResolvedValue({ ok: true, registro: { transacaoId: "x1", baixas: 2, esperado: 294, movimentado: 294, ajuste: 0 } });
    const aoConciliado = abrir();
    const ligar = await screen.findByRole("button", { name: "Ligar às baixas marcadas" });
    expect(ligar).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(screen.getByLabelText("Vincular a baixa de CR-b1"));
    expect(screen.getByRole("button", { name: "Ligar às baixas marcadas" })).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(screen.getByLabelText("Vincular a baixa de CR-b2"));
    await userEvent.click(screen.getByRole("button", { name: "Ligar às baixas marcadas" }));

    await waitFor(() => expect(conciliacao.vincularBaixas).toHaveBeenCalledWith("x1", expect.arrayContaining(["b1", "b2"])));
    expect(aoConciliado).toHaveBeenCalledOnce();
  });

  it("sem baixas existentes a seção não aparece", async () => {
    conciliacao.carregarSugestoes.mockResolvedValue([]);
    conciliacao.carregarCandidatos.mockResolvedValue([]);
    render(
      <Tela>
        <ConciliarTransacao transacao={transacao()} aoFechar={vi.fn()} aoConciliado={vi.fn()} />
      </Tela>,
    );
    await screen.findByText("Nenhum título em aberto para ligar a este lançamento.");
    expect(screen.queryByRole("region", { name: "Baixas já lançadas" })).not.toBeInTheDocument();
  });
});

describe("resultado por categoria e contas recorrentes", () => {
  it("o resultado mostra receitas, despesas e o resultado do período", async () => {
    consultas.carregarResultadoPorCategoria.mockResolvedValue({
      ok: true,
      dados: {
        de: "2026-11-01", ate: "2026-11-21", totalReceitas: 305, totalTaxas: 9, totalDespesas: 90, resultado: 206,
        receitas: [{ categoriaId: "c1", categoria: "Receitas › Vendas", valor: 305 }],
        despesas: [{ categoriaId: "c2", categoria: "Despesas › Aluguel", valor: 90 }],
      },
    });
    render(
      <Tela>
        <ResultadoPorCategoria />
      </Tela>,
    );

    expect(await screen.findByText("Receitas › Vendas")).toBeInTheDocument();
    expect(screen.getByText("Despesas › Aluguel")).toBeInTheDocument();
    expect(screen.getByText("Resultado").closest("div")).toHaveTextContent("R$ 206,00");
  });

  it("gerar contas recorrentes informa quantas contas a pagar nasceram", async () => {
    recorrentes.gerarContasRecorrentes.mockResolvedValue({ ok: true, geracao: { titulosGerados: 3, contasRecorrentes: 1, ateCompetencia: "2026-11-01", comFalha: 0 } });
    render(
      <Tela>
        <ConfirmacaoProvider>
          <AtalhosProvider>
            <NavegacaoProvider inicial="financeiro/gerar-contas-recorrentes">
              <GerarContasRecorrentes />
            </NavegacaoProvider>
          </AtalhosProvider>
        </ConfirmacaoProvider>
      </Tela>,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Gerar" }));

    await waitFor(() => expect(recorrentes.gerarContasRecorrentes).toHaveBeenCalledOnce());
    expect(recorrentes.gerarContasRecorrentes.mock.calls[0]![0]).toMatch(/^\d{4}-\d{2}-01$/);
    expect(await screen.findByText("3 contas a pagar geradas.")).toBeInTheDocument();
  });
});

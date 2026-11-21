// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { TransacaoBancaria } from "@/features/financeiro/conciliacao/api";

const conciliacao = vi.hoisted(() => ({
  carregarTransacoes: vi.fn(),
  importarExtrato: vi.fn(),
  carregarSugestoes: vi.fn(),
  carregarCandidatos: vi.fn(),
  conciliar: vi.fn(),
  ignorarTransacao: vi.fn(),
  reabrirTransacao: vi.fn(),
}));
const consultas = vi.hoisted(() => ({ carregarFluxoDeCaixa: vi.fn(), carregarAgendaDoCartao: vi.fn() }));
const contas = vi.hoisted(() => ({ carregarContasBancarias: vi.fn() }));

vi.mock("@/features/financeiro/conciliacao/api", () => conciliacao);
vi.mock("@/features/financeiro/consultas/api", () => consultas);
vi.mock("@/features/financeiro/contas/api", () => contas);

const { ConciliarTransacao } = await import("@/features/financeiro/conciliacao/ConciliarTransacao");
const { ImportarExtrato } = await import("@/features/financeiro/conciliacao/ImportarExtrato");
const { FluxoDeCaixa } = await import("@/features/financeiro/consultas/FluxoDeCaixa");
const { AgendaDoCartao } = await import("@/features/financeiro/consultas/AgendaDoCartao");

function transacao(sobre: Partial<TransacaoBancaria> = {}): TransacaoBancaria {
  return { id: "x1", contaBancariaId: "c1", conta: "Itaú PJ", data: "2026-11-16", valor: 294, descricao: "CRED STONE", fitid: "F1", status: "Pendente", motivo: null, resolvidaEm: null, ...sobre };
}

const candidato = (id: string, referencia: string, saldo: number, esperado: number) => ({ id, referencia, descricao: "Venda", pessoa: "Ana", vencimento: "2026-11-14", saldo, esperado, meioDePagamento: "Débito Stone" });

function Tela({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}

beforeEach(() => {
  for (const f of [...Object.values(conciliacao), ...Object.values(consultas), ...Object.values(contas)]) f.mockReset();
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

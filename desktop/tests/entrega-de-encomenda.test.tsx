// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NavegacaoProvider, useNavegacao } from "@/app/navegacao";
import { tipoDaRota, tituloDaRota } from "@/app/modulos";
import type { Encomenda } from "@/features/encomendas/registros/api";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";

const api = vi.hoisted(() => ({ obterEncomenda: vi.fn(), obterEncomendaPeloNumero: vi.fn(), entregarEncomendas: vi.fn() }));
vi.mock("@/features/encomendas/registros/api", () => api);
const vendas = vi.hoisted(() => ({ carregarMeiosParaVenda: vi.fn(), buscarProdutosParaVenda: vi.fn(), obterConfiguracaoDeVendas: vi.fn(), registrarVenda: vi.fn() }));
vi.mock("@/features/vendas/registros/api", () => vendas);

const { EntregaDeEncomendaNaAba } = await import("@/app/entrega/EntregaDeEncomendaNaAba");

function umaEncomenda(prontas = { p: 3, m: 2 }, sobre: Partial<Encomenda> = {}): Encomenda {
  const item = (id: string, tamanho: string, solicitada: number, disponivel: number) => ({ id, ordem: 1, skuId: `s-${tamanho}`, produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho, solicitada, fabricada: disponivel, entregue: 0, disponivel, precoUnitario: 50, total: 50 * solicitada, doEstoque: false, observacao: null, imagemUrl: null });
  return {
    versao: 1, id: "e1", numero: 1, referencia: "ENC-000001", dataDoPedido: "2026-11-16", previsaoDeEntrega: "2026-12-16", clienteId: "c1", cliente: "Ana Cliente", clienteTelefone: null,
    status: "Pronta", prazo: "NoPrazo", observacao: null, producaoIniciadaEm: null, canceladaEm: null, motivoDoCancelamento: null, total: 250, recebido: 100,
    itens: [item("i1", "P", 3, prontas.p), item("i2", "M", 2, prontas.m)],
    recebiveis: [
      { tituloId: "t1", referencia: "CR-000001", meio: "Dinheiro", parcela: 1, totalDeParcelas: 1, vencimento: "2026-11-16", valor: 100, valorBaixado: 100, status: "Quitado", origem: "Encomenda" },
      { tituloId: "t2", referencia: "CR-000002", meio: null, parcela: 1, totalDeParcelas: 1, vencimento: "2026-12-16", valor: 150, valorBaixado: 0, status: "Aberto", origem: "Encomenda" },
    ],
    entregas: [], mensagemParaOCliente: "",
    ...sobre,
  };
}

/** A tela como o app a monta: a rota da aba decide se pede o número ou mostra a venda. */
function Aba() {
  const { rota } = useNavegacao();
  return <EntregaDeEncomendaNaAba encomendaId={rota.split("/")[2]} />;
}

async function abrirPeloNumero(numero: string) {
  render(
    <ToastProvider>
      <ConfirmacaoProvider>
        <NavegacaoProvider inicial="vendas/entregar-encomenda">
          <Aba />
        </NavegacaoProvider>
      </ConfirmacaoProvider>
    </ToastProvider>,
  );
  await userEvent.type(screen.getByLabelText("Número da encomenda"), `${numero}{Enter}`);
}

/** Abre a aba da venda (a navegação de verdade abre outra aba; aqui a rota vem pronta). */
function abrirVenda() {
  render(
    <ToastProvider>
      <ConfirmacaoProvider>
        <NavegacaoProvider inicial="vendas">
          <EntregaDeEncomendaNaAba encomendaId="e1" />
        </NavegacaoProvider>
      </ConfirmacaoProvider>
    </ToastProvider>,
  );
}

beforeEach(() => {
  for (const f of [...Object.values(api), ...Object.values(vendas)]) f.mockReset();
  api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda(), status: 200 });
  api.entregarEncomendas.mockResolvedValue({ ok: true, registro: { vendaId: "v1", vendaReferencia: "VEN-000007", encomendas: ["e1"] } });
  vendas.carregarMeiosParaVenda.mockResolvedValue({ itens: [{ id: "m1", nome: "Dinheiro", tipo: "Dinheiro", contaBancaria: "Caixa", aceitaParcelas: false, ativo: true }], total: 1 });
  vendas.obterConfiguracaoDeVendas.mockResolvedValue(null);
  vendas.buscarProdutosParaVenda.mockResolvedValue([]);
});

describe("venda da entrega", () => {
  it("abre preenchida com as peças prontas e registra a entrega sem cobrar o que a encomenda já cobrou", async () => {
    abrirVenda();

    expect(await screen.findByRole("heading", { name: "Fazer a venda da ENC-000001" })).toBeInTheDocument();
    expect(screen.getByLabelText("Quantidade de R1 P")).toHaveValue("3");
    expect(screen.getByLabelText("Quantidade de R1 M")).toHaveValue("2");
    expect(screen.getByLabelText("Preço de R1 P")).toBeDisabled();
    expect(screen.getByText("Nada a cobrar nesta venda.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));

    await waitFor(() => expect(api.entregarEncomendas).toHaveBeenCalledOnce());
    expect(api.entregarEncomendas).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: "c1", itens: [{ itemDeEncomendaId: "i1", quantidade: 3 }, { itemDeEncomendaId: "i2", quantidade: 2 }], itensDeEstoque: [], pagamentos: [], vencimentoDoRestante: null }),
    );
    expect(vendas.registrarVenda).not.toHaveBeenCalled();
  });

  it("não passa das peças prontas", async () => {
    abrirVenda();

    await userEvent.click(await screen.findByRole("button", { name: "Aumentar R1 P" }));

    expect(screen.getByLabelText("Quantidade de R1 P")).toHaveValue("3");
  });

  it("junta outra encomenda pelo número na mesma venda", async () => {
    const outra = umaEncomenda(undefined, { id: "e2", numero: 2, referencia: "ENC-000002", recebiveis: [] });
    api.obterEncomendaPeloNumero.mockResolvedValue({ ...outra, itens: [{ ...outra.itens[0]!, id: "i9", disponivel: 1 }] });
    abrirVenda();

    await userEvent.type(await screen.findByLabelText("Juntar outra encomenda (número)"), "2{Enter}");

    expect(await screen.findByText("Da ENC-000002: 1 pronta(s)")).toBeInTheDocument();
    expect(api.entregarEncomendas).not.toHaveBeenCalled();
  });
});

describe("entregar pelo número", () => {
  it("avisa que nem tudo está pronto e, desistindo, fica na tela", async () => {
    api.obterEncomendaPeloNumero.mockResolvedValue(umaEncomenda({ p: 1, m: 0 }));
    await abrirPeloNumero("1");

    expect(await screen.findByText(/1 de 5 peça\(s\) estão prontas/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.getByLabelText("Número da encomenda")).toBeInTheDocument();
  });

  it("com nada pronto, só avisa", async () => {
    api.obterEncomendaPeloNumero.mockResolvedValue(umaEncomenda({ p: 0, m: 0 }));
    await abrirPeloNumero("1");

    expect(await screen.findByText(/ainda não tem peça pronta/)).toBeInTheDocument();
  });

  it("número que não existe é dito", async () => {
    api.obterEncomendaPeloNumero.mockResolvedValue(null);
    await abrirPeloNumero("99");

    expect(await screen.findByText("Não há encomenda com o número 99.")).toBeInTheDocument();
  });

  it("tem aba própria, sem tomar a da Nova venda, igual pelos dois módulos", () => {
    expect(tituloDaRota("vendas/entregar-encomenda/e1")).toBe("Fazer a venda da encomenda");
    expect(tipoDaRota("encomendas/entregar-encomenda/e1")).toBe(tipoDaRota("vendas/entregar-encomenda"));
    expect(tipoDaRota("vendas/entregar-encomenda")).not.toBe(tipoDaRota("vendas/vendas/nova"));
  });
});

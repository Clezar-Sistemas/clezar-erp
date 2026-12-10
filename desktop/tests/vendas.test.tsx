// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { Venda } from "@/features/vendas/registros/api";

const api = vi.hoisted(() => ({
  carregarVendas: vi.fn(),
  obterVenda: vi.fn(),
  registrarVenda: vi.fn(),
  cancelarVenda: vi.fn(),
  carregarTotaisDeVendas: vi.fn(),
  buscarProdutosParaVenda: vi.fn(),
  carregarVendasPorProduto: vi.fn(),
  obterConfiguracaoDeVendas: vi.fn(),
  salvarConfiguracaoDeVendas: vi.fn(),
  carregarMeiosParaVenda: vi.fn(),
}));

vi.mock("@/features/vendas/registros/api", () => api);

const { NovaVenda } = await import("@/features/vendas/registros/NovaVenda");
const { DetalheDaVenda } = await import("@/features/vendas/registros/DetalheDaVenda");
const { TotaisDasVendas } = await import("@/features/vendas/registros/TotaisDasVendas");
const { ConfiguracaoDeVendas } = await import("@/features/vendas/configuracao/ConfiguracaoDeVendas");

function Tela({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}

const config = { permitirVendaSemEstoque: false, avisarVendaSemEstoque: true, destacarTamanhosSemEstoque: true, identificacaoNoAviso: "Referencia" as const, diasDeAlertaDeEncomenda: 3, mensagemDeEncomendaParcial: "Parcial {cliente}", mensagemDeEncomendaConcluida: "Pronta {referencia}" };

function umaVenda(sobre: Partial<Venda> = {}): Venda {
  return {
    versao: 1,
    troco: 0,
    id: "v1", numero: 1, referencia: "VEN-000001", data: "2026-11-16", clienteId: null, revendedorId: null, pessoa: "Consumidor final", origem: "Balcao", tipoDePreco: "Varejo",
    subtotal: 100, desconto: 0, total: 100, observacao: null, status: "Gerada", canceladaEm: null, motivoDoCancelamento: null,
    itens: [{ id: "i1", ordem: 1, skuId: "s-p", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "P", quantidade: 2, precoUnitario: 50, desconto: 0, total: 100, origem: "Estoque", devolvida: 0, valorNaVenda: 0 }],
    pagamentos: [{ tituloId: "t1", referencia: "CR-000001", meio: "Crédito Stone", parcela: 1, totalDeParcelas: 1, vencimento: "2026-11-18", valor: 100, taxaPercentual: 3, valorLiquido: 97, status: "Aberto", pagador: "Ana" }],
    recebimento: { bruto: 100, taxa: 3, liquido: 97, previsaoDeRecebimento: "2026-11-18", acrescimoDaTaxa: 0 },
    saldoAReceber: 0,
    devolucoes: [],
    ...sobre,
  };
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  api.obterConfiguracaoDeVendas.mockResolvedValue(config);
  api.carregarMeiosParaVenda.mockResolvedValue({
    itens: [
      { id: "m1", nome: "Dinheiro", tipo: "Dinheiro", contaBancaria: "Caixa", aceitaParcelas: false, ativo: true },
      { id: "m2", nome: "Crédito Stone", tipo: "CartaoDeCredito", contaBancaria: "Itaú", aceitaParcelas: true, ativo: true },
    ],
    total: 2,
  });
  api.buscarProdutosParaVenda.mockResolvedValue([
    { produtoId: "p1", referencia: "R1", nome: "Pijama", imagemUrl: null, precoVarejo: 50, precoAtacado: 40, tamanhos: [{ skuId: "s-p", tamanho: "P", saldo: 10 }, { skuId: "s-m", tamanho: "M", saldo: 1 }] },
  ]);
});

function abrirPdv(aoRegistrada = vi.fn()) {
  render(
    <Tela>
      <NovaVenda aoRegistrada={aoRegistrada} seletorDeCliente={(escolher) => <button type="button" onClick={() => escolher("c1")}>Escolher cliente</button>} />
    </Tela>,
  );
  return aoRegistrada;
}

/** Lança um item na linha Produto / Tamanho / Qtd.: escolhe o primeiro produto da busca, o tamanho e a quantidade. */
async function lancarItem(tamanho: string, quantidade: string) {
  await userEvent.type(screen.getByLabelText("Buscar produto"), "R1");
  await screen.findByRole("button", { name: /^R1 · Pijama/ });
  await userEvent.type(screen.getByLabelText("Buscar produto"), "{Enter}");
  await userEvent.click(screen.getByLabelText("Tamanho"));
  await userEvent.click(await screen.findByRole("option", { name: new RegExp(`^${tamanho}`) }));
  await userEvent.clear(screen.getByLabelText("Qtd."));
  await userEvent.type(screen.getByLabelText("Qtd."), `${quantidade}{Enter}`);
}

async function escolherEPor(quantidadeP: string) {
  await lancarItem("P", quantidadeP);
}

/** Adiciona um pagamento pelo botão do painel: meio, avançar, valor (já com o que falta) e confirmar. */
async function adicionarPagamento(meio: string, valor?: string) {
  await userEvent.click(screen.getByRole("button", { name: "Adicionar pagamento" }));
  const janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
  await userEvent.click(within(janela).getByRole("radio", { name: meio }));
  await userEvent.click(within(janela).getByRole("button", { name: "Avançar para valor" }));
  const etapa = screen.getByRole("dialog", { name: "Valor recebido" });
  if (valor) {
    const campo = within(etapa).getByLabelText("Valor recebido");
    await userEvent.clear(campo);
    await userEvent.type(campo, valor);
  }
  return etapa;
}

describe("nova venda (PDV)", () => {
  it("busca, quantidades por tamanho com Enter, carrinho, pagamento que fecha e registro", async () => {
    api.registrarVenda.mockResolvedValue({ ok: true, registro: umaVenda() });
    const aoRegistrada = abrirPdv();

    await escolherEPor("2");
    expect(await screen.findByLabelText("Quantidade de R1 P")).toHaveValue("2");
    expect(screen.getAllByText("R$ 100,00", { selector: "dd" }).length).toBeGreaterThan(0);

    // O pagamento já vem com o total: só falta escolher o meio.
    await userEvent.click(screen.getByRole("button", { name: "Pagamento" }));
    const etapa = await adicionarPagamento("Dinheiro");
    await userEvent.click(within(etapa).getByRole("button", { name: "Confirmar pagamento" }));
    expect(screen.getByRole("status")).toHaveTextContent("Pago por inteiro");

    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));

    await waitFor(() => expect(api.registrarVenda).toHaveBeenCalledOnce());
    expect(api.registrarVenda).toHaveBeenCalledWith(
      expect.objectContaining({
        clienteId: null,
        origem: "Balcao",
        tipoDePreco: "Varejo",
        itens: [{ skuId: "s-p", quantidade: 2, precoUnitario: "50.00", desconto: "0.00" }],
        pagamentos: [{ meioDePagamentoId: "m1", valor: "100.00", parcelas: 1, bandeira: null, primeiroVencimento: null }],
      }),
    );
    expect(aoRegistrada).toHaveBeenCalledOnce();
  });

  it("mostra o pagamento no painel da direita, sem passos, e só imprime com item na venda", async () => {
    abrirPdv();

    expect(screen.queryByRole("navigation", { name: "Passos" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Imprimir" })).toHaveAttribute("aria-disabled", "true");

    await escolherEPor("2");
    await userEvent.click(screen.getByRole("button", { name: "Pagamento" }));
    expect(within(screen.getByRole("complementary", { name: "Resumo" })).getByRole("button", { name: "Adicionar pagamento" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Imprimir" })).not.toHaveAttribute("aria-disabled", "true");
  });

  it("leva o cliente escolhido pelo seletor que o app entrega", async () => {
    api.registrarVenda.mockResolvedValue({ ok: true, registro: umaVenda() });
    abrirPdv();

    await userEvent.click(screen.getByRole("button", { name: "Escolher cliente" }));
    await escolherEPor("1");
    await userEvent.click(screen.getByRole("button", { name: "Pagamento" }));
    const etapa = await adicionarPagamento("Dinheiro");
    await userEvent.click(within(etapa).getByRole("button", { name: "Confirmar pagamento" }));
    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));

    await waitFor(() => expect(api.registrarVenda).toHaveBeenCalledWith(expect.objectContaining({ clienteId: "c1" })));
  });

  it("registrar sem pagamento abre a janela em duas etapas (meio, depois valor) e conclui dali", async () => {
    api.registrarVenda.mockResolvedValue({ ok: true, registro: umaVenda() });
    const aoRegistrada = abrirPdv();
    await escolherEPor("2");

    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));
    expect(api.registrarVenda).not.toHaveBeenCalled();
    const janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
    expect(within(janela).getByRole("button", { name: "Avançar para valor" })).toBeDisabled();

    await userEvent.click(within(janela).getByRole("radio", { name: "Dinheiro" }));
    await userEvent.click(within(janela).getByRole("button", { name: "Avançar para valor" }));
    // O valor já vem com o total.
    expect(within(screen.getByRole("dialog", { name: "Valor recebido" })).getByLabelText("Valor recebido")).toHaveValue("R$ 100,00");
    await userEvent.click(screen.getByRole("button", { name: "Concluir venda", hidden: false }));

    await waitFor(() => expect(api.registrarVenda).toHaveBeenCalledWith(expect.objectContaining({ pagamentos: [expect.objectContaining({ meioDePagamentoId: "m1", valor: "100.00" })] })));
    expect(aoRegistrada).toHaveBeenCalledOnce();
  });

  it("na janela, valor menor que o total lança um pagamento parcial e volta para escolher o próximo meio; maior que o total, em dinheiro, vira troco", async () => {
    abrirPdv();
    await escolherEPor("2");

    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));
    let janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
    await userEvent.click(within(janela).getByRole("radio", { name: "Dinheiro" }));
    await userEvent.click(within(janela).getByRole("button", { name: "Avançar para valor" }));

    janela = screen.getByRole("dialog", { name: "Valor recebido" });
    const campo = within(janela).getByLabelText("Valor recebido");
    await userEvent.clear(campo);
    await userEvent.type(campo, "150");
    expect(janela).toHaveTextContent("Troco R$ 50,00");
    expect(within(janela).getByRole("button", { name: "Concluir venda" })).toBeEnabled();

    await userEvent.clear(campo);
    await userEvent.type(campo, "60");
    await userEvent.click(within(janela).getByRole("button", { name: "Lançar e escolher o próximo" }));

    janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
    expect(janela).toHaveTextContent("Falta R$ 40,00");
    expect(within(janela).getByLabelText("Pagamentos lançados")).toHaveTextContent("Dinheiro R$ 60,00");
    expect(api.registrarVenda).not.toHaveBeenCalled();
  });

  it("dinheiro a mais registra o valor do total e o troco", async () => {
    abrirPdv();
    await escolherEPor("2");
    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));
    let janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
    await userEvent.click(within(janela).getByRole("radio", { name: "Dinheiro" }));
    await userEvent.click(within(janela).getByRole("button", { name: "Avançar para valor" }));
    janela = screen.getByRole("dialog", { name: "Valor recebido" });
    const campo = within(janela).getByLabelText("Valor recebido");
    await userEvent.clear(campo);
    await userEvent.type(campo, "150");
    api.registrarVenda.mockResolvedValue({ ok: true, registro: umaVenda() });
    await userEvent.click(within(janela).getByRole("button", { name: "Concluir venda" }));

    expect(api.registrarVenda).toHaveBeenCalledWith(expect.objectContaining({ pagamentos: [expect.objectContaining({ valor: "100.00", troco: "50.00" })] }));
  });

  it("meio recebido na hora e sem conta de destino já aparece indisponível na escolha, com o motivo", async () => {
    api.carregarMeiosParaVenda.mockResolvedValue({
      itens: [
        { id: "m1", nome: "Dinheiro", tipo: "Dinheiro", contaBancaria: "Caixa", aceitaParcelas: false, ativo: true, aguardaConciliacao: false },
        { id: "m9", nome: "Aaaa", tipo: "Outros", contaBancaria: null, aceitaParcelas: false, ativo: true, aguardaConciliacao: false },
      ],
      total: 2,
    });
    abrirPdv();
    await escolherEPor("2");

    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));
    const janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
    const aaaa = within(janela).getByRole("radio", { name: /Aaaa/ });
    expect(aaaa).toBeDisabled();
    expect(janela).toHaveTextContent("Sem conta de destino: configure no cadastro do meio.");
    expect(within(janela).getByRole("radio", { name: "Dinheiro" })).toBeEnabled();
  });

  it("avisa quando a quantidade passa do saldo mostrado", async () => {
    abrirPdv();
    await escolherEPor("11");

    // Aviso por toast, em português claro: o produto, o saldo, o que foi pedido e o que fazer.
    expect(await screen.findByText(/R1 com só 10 em estoque no tamanho P\. Reduza para 10 ou menos/)).toBeInTheDocument();
  });

  it("só pergunta parcelas e bandeira quando o meio pede", async () => {
    abrirPdv();
    await escolherEPor("2");

    await userEvent.click(screen.getByRole("button", { name: "Pagamento" }));
    let etapa = await adicionarPagamento("Dinheiro");
    expect(within(etapa).queryByLabelText("Parcelas")).not.toBeInTheDocument();

    await userEvent.click(within(etapa).getByRole("button", { name: "Trocar meio" }));
    await userEvent.click(await screen.findByRole("radio", { name: "Crédito Stone" }));
    await userEvent.click(screen.getByRole("button", { name: "Avançar para valor" }));
    etapa = screen.getByRole("dialog", { name: "Valor recebido" });
    expect(within(etapa).getByLabelText("Parcelas")).toBeInTheDocument();
    expect(within(etapa).getByLabelText("Bandeira")).toBeInTheDocument();
  });

  it("a recusa do servidor (sem saldo) aparece como aviso e a tela continua aberta", async () => {
    api.registrarVenda.mockResolvedValue({ ok: false, erro: "Sem saldo: R1 M (há 1, pediu 2)." });
    const aoRegistrada = abrirPdv();
    await escolherEPor("2");
    await userEvent.click(screen.getByRole("button", { name: "Pagamento" }));
    const etapa = await adicionarPagamento("Dinheiro");
    await userEvent.click(within(etapa).getByRole("button", { name: "Confirmar pagamento" }));

    await userEvent.click(screen.getByRole("button", { name: "Registrar venda" }));

    expect(await screen.findByText("Sem saldo: R1 M (há 1, pediu 2).")).toBeInTheDocument();
    expect(aoRegistrada).not.toHaveBeenCalled();
  });
});

describe("detalhe da venda", () => {
  it("mostra itens, pagamentos e o resumo do recebimento, e cancela com o motivo", async () => {
    api.obterVenda.mockResolvedValue({ registro: umaVenda(), status: 200 });
    api.cancelarVenda.mockResolvedValue({ ok: true, registro: umaVenda({ status: "Cancelada", motivoDoCancelamento: "Cliente desistiu", canceladaEm: "2026-11-17" }) });
    const aoCancelada = vi.fn();
    render(
      <Tela>
        <DetalheDaVenda vendaId="v1" aoFechar={vi.fn()} aoCancelada={aoCancelada} />
      </Tela>,
    );

    expect(await screen.findByText("VEN-000001 · Consumidor final")).toBeInTheDocument();
    expect(screen.getByText(/Crédito Stone/)).toBeInTheDocument();
    const resumo = screen.getByLabelText("Resumo do recebimento");
    expect(resumo).toHaveTextContent("R$ 97,00");
    expect(resumo).toHaveTextContent("-R$ 3,00");

    await userEvent.click(screen.getByRole("button", { name: "Cancelar venda" }));
    expect(screen.getAllByRole("button", { name: "Cancelar venda" }).at(-1)).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(screen.getByLabelText("Motivo do cancelamento"), "Cliente desistiu");
    await userEvent.click(screen.getAllByRole("button", { name: "Cancelar venda" }).at(-1)!);

    await waitFor(() => expect(api.cancelarVenda).toHaveBeenCalledWith("v1", "Cliente desistiu"));
    expect(aoCancelada).toHaveBeenCalledOnce();
    expect(await screen.findByText(/Cancelada em 17\/11\/2026: Cliente desistiu/)).toBeInTheDocument();
  });

  it("mostra a taxa paga pelo cliente só quando ela foi repassada", async () => {
    api.obterVenda.mockResolvedValue({ registro: umaVenda({ recebimento: { bruto: 103.09, taxa: 3.09, liquido: 100, previsaoDeRecebimento: "2026-11-18", acrescimoDaTaxa: 3.09 } }), status: 200 });
    render(
      <Tela>
        <DetalheDaVenda vendaId="v1" aoFechar={vi.fn()} aoCancelada={vi.fn()} />
      </Tela>,
    );

    const resumo = await screen.findByLabelText("Resumo do recebimento");
    expect(resumo).toHaveTextContent("Taxa paga pelo cliente");
    expect(resumo).toHaveTextContent("+R$ 3,09");
    expect(resumo).toHaveTextContent("R$ 100,00");
  });

  it("sem repasse, o resumo não fala de taxa paga pelo cliente", async () => {
    api.obterVenda.mockResolvedValue({ registro: umaVenda(), status: 200 });
    render(
      <Tela>
        <DetalheDaVenda vendaId="v1" aoFechar={vi.fn()} aoCancelada={vi.fn()} />
      </Tela>,
    );

    expect(await screen.findByLabelText("Resumo do recebimento")).not.toHaveTextContent("Taxa paga pelo cliente");
  });

  it("a recusa do cancelamento (recebido depois) aparece como aviso", async () => {
    api.obterVenda.mockResolvedValue({ registro: umaVenda(), status: 200 });
    api.cancelarVenda.mockResolvedValue({ ok: false, erro: "Há parcela já recebida depois do lançamento. Estorne essas baixas antes de cancelar." });
    render(
      <Tela>
        <DetalheDaVenda vendaId="v1" aoFechar={vi.fn()} aoCancelada={vi.fn()} />
      </Tela>,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Cancelar venda" }));
    await userEvent.type(screen.getByLabelText("Motivo do cancelamento"), "Erro de digitação");
    await userEvent.click(screen.getAllByRole("button", { name: "Cancelar venda" }).at(-1)!);

    expect(await screen.findByText(/Estorne essas baixas antes de cancelar/)).toBeInTheDocument();
  });

  it("venda cancelada não oferece cancelar de novo", async () => {
    api.obterVenda.mockResolvedValue({ registro: umaVenda({ status: "Cancelada", motivoDoCancelamento: "Erro", canceladaEm: "2026-11-17" }), status: 200 });
    render(
      <Tela>
        <DetalheDaVenda vendaId="v1" aoFechar={vi.fn()} aoCancelada={vi.fn()} />
      </Tela>,
    );

    await screen.findByText("VEN-000001 · Consumidor final");
    expect(screen.queryByRole("button", { name: "Cancelar venda" })).not.toBeInTheDocument();
  });
});

describe("totais da lista de vendas", () => {
  it("mostra o vendido com vendas e peças, e o cancelado", () => {
    render(<TotaisDasVendas totais={{ vendido: 180, vendas: 2, pecas: 4, cancelado: 130, canceladas: 1 }} />);

    const totais = screen.getByLabelText("Totais da lista");
    expect(totais).toHaveTextContent("R$ 180,00");
    expect(totais).toHaveTextContent("2 vendas · 4 peças");
    expect(totais).toHaveTextContent("R$ 130,00");
    expect(totais).toHaveTextContent("1 venda");
  });
});

describe("configurações de venda", () => {
  it("carrega, salva as escolhas e volta ao padrão com mensagem vazia", async () => {
    api.salvarConfiguracaoDeVendas.mockResolvedValue({ ok: true, registro: { ...config, permitirVendaSemEstoque: true, diasDeAlertaDeEncomenda: 5 } });
    render(
      <Tela>
        <ConfiguracaoDeVendas />
      </Tela>,
    );

    await userEvent.click(await screen.findByLabelText(/Permitir vender mais do que há em saldo/));
    await userEvent.clear(screen.getByLabelText("Dias antes da entrega para marcar como próxima do prazo"));
    await userEvent.type(screen.getByLabelText("Dias antes da entrega para marcar como próxima do prazo"), "5");
    await userEvent.clear(screen.getByLabelText("Mensagem de WhatsApp: encomenda parcialmente pronta"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.salvarConfiguracaoDeVendas).toHaveBeenCalledOnce());
    expect(api.salvarConfiguracaoDeVendas).toHaveBeenCalledWith({
      permitirVendaSemEstoque: true,
      identificacaoNoAviso: "Referencia",
      avisarVendaSemEstoque: true,
      destacarTamanhosSemEstoque: true,
      diasDeAlertaDeEncomenda: 5,
      mensagemDeEncomendaParcial: null,
      mensagemDeEncomendaConcluida: "Pronta {referencia}",
    });
    expect(await screen.findByText("Configuração salva.")).toBeInTheDocument();
  });

  it("não salva com o alerta fora da faixa", async () => {
    render(
      <Tela>
        <ConfiguracaoDeVendas />
      </Tela>,
    );

    await userEvent.clear(await screen.findByLabelText("Dias antes da entrega para marcar como próxima do prazo"));

    const salvar = screen.getByRole("button", { name: "Salvar" });
    expect(salvar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(salvar);
    expect(api.salvarConfiguracaoDeVendas).not.toHaveBeenCalled();
  });
});

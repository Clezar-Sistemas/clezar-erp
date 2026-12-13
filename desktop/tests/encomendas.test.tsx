// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { Encomenda } from "@/features/encomendas/registros/api";

const api = vi.hoisted(() => ({
  carregarEncomendas: vi.fn(),
  obterEncomenda: vi.fn(),
  registrarEncomenda: vi.fn(),
  registrarProducao: vi.fn(),
  entregarEncomendas: vi.fn(),
  cancelarEncomenda: vi.fn(),
  carregarTotaisDeEncomendas: vi.fn(),
  carregarOutrasDoCliente: vi.fn(),
  carregarProntasDeOutrosClientes: vi.fn(),
  carregarMeiosParaEncomenda: vi.fn(),
  buscarProdutosParaEncomenda: vi.fn(),
  obterConfiguracaoParaEncomenda: vi.fn(),
  obterTamanhosDasGrades: vi.fn(),
}));

vi.mock("@/features/encomendas/registros/api", () => api);

const whatsapp = vi.hoisted(() => ({ listarNumeros: vi.fn(), enfileirarMensagem: vi.fn() }));
vi.mock("@/features/whatsapp/api", () => whatsapp);

const { NovaEncomenda } = await import("@/features/encomendas/registros/NovaEncomenda");
const { DetalheDaEncomenda } = await import("@/features/encomendas/registros/DetalheDaEncomenda");
const { ProducaoDaEncomenda } = await import("@/features/encomendas/registros/ProducaoDaEncomenda");
const { EntregarEncomenda } = await import("@/features/encomendas/registros/EntregarEncomenda");
const { TotaisDasEncomendas } = await import("@/features/encomendas/registros/TotaisDasEncomendas");

function Tela({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}

function umaEncomenda(sobre: Partial<Encomenda> = {}): Encomenda {
  return {
    versao: 1,
    id: "e1", numero: 1, referencia: "ENC-000001", dataDoPedido: "2026-11-16", previsaoDeEntrega: "2026-12-16", clienteId: "c1", cliente: "Ana Cliente", clienteTelefone: "41999990000",
    status: "Pronta", prazo: "NoPrazo", observacao: null, producaoIniciadaEm: null, canceladaEm: null, motivoDoCancelamento: null, total: 250, recebido: 100,
    itens: [
      { id: "i1", ordem: 1, skuId: "s-p", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "P", solicitada: 3, fabricada: 3, entregue: 0, disponivel: 3, precoUnitario: 50, total: 150, doEstoque: false, observacao: null, imagemUrl: null },
      { id: "i2", ordem: 2, skuId: "s-m", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "M", solicitada: 2, fabricada: 2, entregue: 0, disponivel: 2, precoUnitario: 50, total: 100, doEstoque: false, observacao: null, imagemUrl: null },
    ],
    recebiveis: [
      { tituloId: "t1", referencia: "CR-000001", meio: "Dinheiro", parcela: 1, totalDeParcelas: 1, vencimento: "2026-11-16", valor: 100, valorBaixado: 100, status: "Quitado", origem: "Encomenda" },
      { tituloId: "t2", referencia: "CR-000002", meio: null, parcela: 1, totalDeParcelas: 1, vencimento: "2026-12-16", valor: 150, valorBaixado: 0, status: "Aberto", origem: "Encomenda" },
    ],
    entregas: [],
    mensagemParaOCliente: "Olá, Ana Cliente! Sua encomenda ENC-000001 está pronta.",
    ...sobre,
  };
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  api.obterConfiguracaoParaEncomenda.mockResolvedValue({ permitirVendaSemEstoque: false, avisarVendaSemEstoque: true, destacarTamanhosSemEstoque: true, identificacaoNoAviso: "Referencia" as const, diasDeAlertaDeEncomenda: 3, mensagemDeEncomendaParcial: "", mensagemDeEncomendaConcluida: "" });
  api.carregarMeiosParaEncomenda.mockResolvedValue({ itens: [{ id: "m1", nome: "Dinheiro", tipo: "Dinheiro", contaBancaria: "Caixa", aceitaParcelas: false, ativo: true }], total: 1 });
  api.carregarOutrasDoCliente.mockResolvedValue([]);
  api.obterTamanhosDasGrades.mockResolvedValue(["P", "M", "G"]);
  api.carregarProntasDeOutrosClientes.mockResolvedValue([]);
  api.buscarProdutosParaEncomenda.mockResolvedValue([
    { produtoId: "p1", referencia: "R1", nome: "Pijama", imagemUrl: null, precoVarejo: 50, precoAtacado: 40, tamanhos: [{ skuId: "s-p", tamanho: "P", saldo: 0 }, { skuId: "s-m", tamanho: "M", saldo: 0 }] },
  ]);
});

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

describe("nova encomenda", () => {
  it("escolhe o cliente, a previsão, as peças com preço e o sinal, e registra", async () => {
    api.registrarEncomenda.mockResolvedValue({ ok: true, registro: umaEncomenda() });
    const aoRegistrada = vi.fn();
    render(
      <Tela>
        <NovaEncomenda aoRegistrada={aoRegistrada} seletorDeCliente={(escolher) => <button type="button" onClick={() => escolher("c1")}>Escolher cliente</button>} />
      </Tela>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Escolher cliente" }));
    fireEvent.change(screen.getByLabelText("Previsão de entrega"), { target: { value: "2099-12-31" } });
    await lancarItem("P", "3");
    await lancarItem("M", "2");
    expect(screen.getByText("R$ 250,00", { selector: "dd" })).toBeInTheDocument();

    // Sem sinal, o registro já vale (o restante fica a receber na previsão).
    await userEvent.click(screen.getByRole("button", { name: "Sinal (opcional)" }));
    await userEvent.click(screen.getByRole("button", { name: "Adicionar pagamento" }));
    const janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
    await userEvent.click(within(janela).getByRole("radio", { name: "Dinheiro" }));
    await userEvent.click(within(janela).getByRole("button", { name: "Avançar para valor" }));
    const etapa = screen.getByRole("dialog", { name: "Valor recebido" });
    await userEvent.clear(within(etapa).getByLabelText("Valor recebido"));
    await userEvent.type(within(etapa).getByLabelText("Valor recebido"), "100");
    await userEvent.click(within(etapa).getByRole("button", { name: "Confirmar pagamento" }));
    expect(within(screen.getByLabelText("Pagamentos")).getByRole("status")).toHaveTextContent("Fica a receber R$ 150,00");
    await userEvent.click(screen.getByRole("button", { name: "Registrar encomenda" }));

    await waitFor(() => expect(api.registrarEncomenda).toHaveBeenCalledOnce());
    expect(api.registrarEncomenda).toHaveBeenCalledWith(
      expect.objectContaining({
        clienteId: "c1",
        previsaoDeEntrega: "2099-12-31",
        itens: [{ skuId: "s-p", quantidade: 3, precoUnitario: "50.00", doEstoque: false }, { skuId: "s-m", quantidade: 2, precoUnitario: "50.00", doEstoque: false }],
        pagamentos: [{ meioDePagamentoId: "m1", valor: "100.00", parcelas: 1, bandeira: null, primeiroVencimento: null }],
      }),
    );
    expect(aoRegistrada).toHaveBeenCalledOnce();
  });

  it("a peça com saldo entra como do estoque, e dá para mandar para a produção", async () => {
    api.buscarProdutosParaEncomenda.mockResolvedValue([{ produtoId: "p1", referencia: "R1", nome: "Pijama", imagemUrl: null, precoVarejo: 50, precoAtacado: 40, tamanhos: [{ skuId: "s-p", tamanho: "P", saldo: 5 }] }]);
    api.registrarEncomenda.mockResolvedValue({ ok: true, registro: umaEncomenda() });
    render(
      <Tela>
        <NovaEncomenda aoRegistrada={vi.fn()} seletorDeCliente={(escolher) => <button type="button" onClick={() => escolher("c1")}>Escolher cliente</button>} />
      </Tela>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Escolher cliente" }));
    fireEvent.change(screen.getByLabelText("Previsão de entrega"), { target: { value: "2099-12-31" } });
    await userEvent.type(screen.getByLabelText("Buscar produto"), "R1");
    await screen.findByRole("button", { name: /^R1 · Pijama/ });
    await userEvent.type(screen.getByLabelText("Buscar produto"), "{Enter}");
    await userEvent.clear(screen.getByLabelText("Qtd."));
    await userEvent.type(screen.getByLabelText("Qtd."), "2{Enter}");

    const saida = screen.getByRole("radiogroup", { name: "De onde sai R1 P" });
    expect(within(saida).getByRole("radio", { name: "Estoque" })).toBeChecked();
    await userEvent.click(within(saida).getByRole("radio", { name: "Produção" }));
    await userEvent.click(screen.getByRole("button", { name: "Registrar encomenda" }));

    await waitFor(() => expect(api.registrarEncomenda).toHaveBeenCalledWith(expect.objectContaining({ itens: [{ skuId: "s-p", quantidade: 2, precoUnitario: "50.00", doEstoque: false }] })));
  });

  it("lança peça fora do cadastro só com tamanho e quantidade, e pede o preço antes de registrar", async () => {
    api.registrarEncomenda.mockResolvedValue({ ok: true, registro: umaEncomenda() });
    render(
      <Tela>
        <NovaEncomenda aoRegistrada={vi.fn()} seletorDeCliente={(escolher) => <button type="button" onClick={() => escolher("c1")}>Escolher cliente</button>} />
      </Tela>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Escolher cliente" }));
    fireEvent.change(screen.getByLabelText("Previsão de entrega"), { target: { value: "2099-12-31" } });

    await userEvent.type(screen.getByLabelText("Tamanho"), "52");
    await userEvent.clear(screen.getByLabelText("Qtd."));
    await userEvent.type(screen.getByLabelText("Qtd."), "2{Enter}");

    const registrar = screen.getByRole("button", { name: "Registrar encomenda" });
    expect(registrar).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(screen.getByLabelText("Preço de Sob medida 52"), "90");
    // O botão liberado é outro elemento (sem a dica do motivo): procurar de novo.
    await userEvent.click(screen.getByRole("button", { name: "Registrar encomenda" }));

    await waitFor(() => expect(api.registrarEncomenda).toHaveBeenCalledWith(expect.objectContaining({ itens: [{ skuId: null, quantidade: 2, precoUnitario: "90.00", doEstoque: false, descricao: "Peça fora do cadastro", tamanho: "52" }] })));
  });

  it("não registra sem cliente, previsão ou peça, e diz o que falta", async () => {
    render(
      <Tela>
        <NovaEncomenda aoRegistrada={vi.fn()} seletorDeCliente={() => null} />
      </Tela>,
    );

    const registrar = screen.getByRole("button", { name: "Registrar encomenda" });
    expect(registrar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(registrar);
    expect(api.registrarEncomenda).not.toHaveBeenCalled();
  });
});

describe("produção", () => {
  it("registra só o que foi fabricado agora e recusa passar do pedido", async () => {
    const encomenda = umaEncomenda({ status: "EmProducao", itens: umaEncomenda().itens.map((i) => ({ ...i, fabricada: 1, disponivel: 1 })) });
    api.registrarProducao.mockResolvedValue({ ok: true, registro: encomenda });
    const aoRegistrada = vi.fn();
    render(
      <Tela>
        <ProducaoDaEncomenda encomenda={encomenda} aoFechar={vi.fn()} aoRegistrada={aoRegistrada} />
      </Tela>,
    );

    await userEvent.type(screen.getByLabelText("Fabricou agora de R1 P"), "5");
    expect(screen.getByRole("button", { name: "Registrar produção" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.clear(screen.getByLabelText("Fabricou agora de R1 P"));
    await userEvent.type(screen.getByLabelText("Fabricou agora de R1 P"), "2");
    await userEvent.click(screen.getByRole("button", { name: "Registrar produção" }));

    await waitFor(() => expect(api.registrarProducao).toHaveBeenCalledWith("e1", [{ itemDeEncomendaId: "i1", quantidade: 2 }]));
    expect(aoRegistrada).toHaveBeenCalledOnce();
  });
});

describe("entrega", () => {
  it("mostra o que o sinal já cobriu e cobra só o resto, vencendo na data escolhida", async () => {
    api.entregarEncomendas.mockResolvedValue({ ok: true, registro: { vendaId: "v1", vendaReferencia: "VEN-000007", encomendas: ["e1"] } });
    const aoEntregue = vi.fn();
    render(
      <Tela>
        <EntregarEncomenda encomenda={umaEncomenda()} aoFechar={vi.fn()} aoEntregue={aoEntregue} />
      </Tela>,
    );

    // Entrega tudo (3 + 2 peças de R$ 50 = R$ 250); o sinal e o restante (R$ 250) cabem e passam para a venda.
    const resumo = await screen.findByLabelText("Resumo da entrega");
    expect(resumo).toHaveTextContent("R$ 250,00");
    expect(resumo).toHaveTextContent("-R$ 250,00");
    expect(screen.getByRole("button", { name: "Registrar entrega" })).not.toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("button", { name: "Registrar entrega" }));

    await waitFor(() => expect(api.entregarEncomendas).toHaveBeenCalledOnce());
    expect(api.entregarEncomendas).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: "c1", itens: [{ itemDeEncomendaId: "i1", quantidade: 3 }, { itemDeEncomendaId: "i2", quantidade: 2 }], itensDeEstoque: [], pagamentos: [], vencimentoDoRestante: null }),
    );
    expect(aoEntregue).toHaveBeenCalledOnce();
  });

  it("leva junto a encomenda de outro cliente: a venda é de quem retira e os itens dela entram no pedido", async () => {
    api.entregarEncomendas.mockResolvedValue({ ok: true, registro: { vendaId: "v1", vendaReferencia: "VEN-000008", encomendas: ["e1", "e2"] } });
    const deOutro = umaEncomenda({
      id: "e2", numero: 2, referencia: "ENC-000002", clienteId: "c2", cliente: "Bia Cliente", recebiveis: [],
      itens: [{ id: "k1", ordem: 1, skuId: "s-p", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "P", solicitada: 1, fabricada: 1, entregue: 0, disponivel: 1, precoUnitario: 50, total: 50, doEstoque: false, observacao: null, imagemUrl: null }],
    });
    api.carregarProntasDeOutrosClientes.mockResolvedValue([{ id: "e2", numero: 2, referencia: "ENC-000002", dataDoPedido: "2026-11-17", clienteId: "c2", cliente: "Bia Cliente", status: "Pronta", fabricadas: 1, entregues: 0 }]);
    api.obterEncomenda.mockResolvedValue({ registro: deOutro, status: 200 });
    render(
      <Tela>
        <EntregarEncomenda encomenda={umaEncomenda()} aoFechar={vi.fn()} aoEntregue={vi.fn()} />
      </Tela>,
    );

    await userEvent.click(await screen.findByText(/Levar também encomendas de outros clientes/));
    await userEvent.click(await screen.findByRole("checkbox", { name: /ENC-000002 · Bia Cliente/ }));
    expect(await screen.findByLabelText("Entregar de ENC-000002 R1 P")).toHaveValue("1");
    // O sinal e o restante da ENC-000001 (R$ 250) cobrem as peças dela; os R$ 50 da outra encomenda ficam a receber de quem retira.
    expect(screen.getByLabelText("Resumo da entrega")).toHaveTextContent("R$ 300,00");
    fireEvent.change(screen.getByLabelText("O restante será pago até"), { target: { value: "2099-12-31" } });
    await userEvent.click(screen.getByRole("button", { name: "Registrar entrega" }));

    await waitFor(() => expect(api.entregarEncomendas).toHaveBeenCalledOnce());
    expect(api.entregarEncomendas).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: "c1", itens: [{ itemDeEncomendaId: "i1", quantidade: 3 }, { itemDeEncomendaId: "i2", quantidade: 2 }, { itemDeEncomendaId: "k1", quantidade: 1 }] }),
    );
  });

  it("desmarcar a encomenda de outro cliente tira os itens dela da entrega", async () => {
    const deOutro = umaEncomenda({ id: "e2", referencia: "ENC-000002", clienteId: "c2", cliente: "Bia Cliente", recebiveis: [], itens: [{ id: "k1", ordem: 1, skuId: "s-p", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "P", solicitada: 1, fabricada: 1, entregue: 0, disponivel: 1, precoUnitario: 50, total: 50, doEstoque: false, observacao: null, imagemUrl: null }] });
    api.carregarProntasDeOutrosClientes.mockResolvedValue([{ id: "e2", numero: 2, referencia: "ENC-000002", dataDoPedido: "2026-11-17", clienteId: "c2", cliente: "Bia Cliente", status: "Pronta", fabricadas: 1, entregues: 0 }]);
    api.obterEncomenda.mockResolvedValue({ registro: deOutro, status: 200 });
    render(
      <Tela>
        <EntregarEncomenda encomenda={umaEncomenda()} aoFechar={vi.fn()} aoEntregue={vi.fn()} />
      </Tela>,
    );

    await userEvent.click(await screen.findByText(/Levar também encomendas de outros clientes/));
    const caixa = await screen.findByRole("checkbox", { name: /ENC-000002/ });
    await userEvent.click(caixa);
    expect(await screen.findByLabelText("Entregar de ENC-000002 R1 P")).toBeInTheDocument();
    await userEvent.click(caixa);

    await waitFor(() => expect(screen.queryByLabelText("Entregar de ENC-000002 R1 P")).not.toBeInTheDocument());
  });

  it("entrega parcial maior que o sinal cobra a diferença e pede a data do restante", async () => {
    render(
      <Tela>
        <EntregarEncomenda encomenda={umaEncomenda({ recebiveis: [] })} aoFechar={vi.fn()} aoEntregue={vi.fn()} />
      </Tela>,
    );

    await userEvent.clear(await screen.findByLabelText("Entregar de ENC-000001 R1 P"));
    await userEvent.type(screen.getByLabelText("Entregar de ENC-000001 R1 P"), "1");
    await userEvent.clear(screen.getByLabelText("Entregar de ENC-000001 R1 M"));

    // Sem sinal, a entrega de 1 peça (R$ 50) é toda cobrada; sem pagamento, o restante precisa de data.
    const botao = screen.getByRole("button", { name: "Registrar entrega" });
    expect(botao).toHaveAttribute("aria-disabled", "true");
    fireEvent.change(await screen.findByLabelText("O restante será pago até"), { target: { value: "2099-12-20" } });
    expect(screen.getByRole("button", { name: "Registrar entrega" })).not.toHaveAttribute("aria-disabled", "true");
  });

  it("não deixa entregar mais do que está fabricado", async () => {
    render(
      <Tela>
        <EntregarEncomenda encomenda={umaEncomenda()} aoFechar={vi.fn()} aoEntregue={vi.fn()} />
      </Tela>,
    );

    await userEvent.clear(await screen.findByLabelText("Entregar de ENC-000001 R1 P"));
    await userEvent.type(screen.getByLabelText("Entregar de ENC-000001 R1 P"), "9");

    expect(screen.getByRole("button", { name: "Registrar entrega" })).toHaveAttribute("aria-disabled", "true");
  });
});

describe("detalhe da encomenda", () => {
  it("mostra itens e recebíveis, avisa por WhatsApp e cancela devolvendo o fabricado ao estoque", async () => {
    api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda(), status: 200 });
    api.cancelarEncomenda.mockResolvedValue({ ok: true, registro: umaEncomenda({ status: "Cancelada", motivoDoCancelamento: "Desistiu", canceladaEm: "2026-11-17" }) });
    whatsapp.listarNumeros.mockResolvedValue([{ id: "n1", apelido: "Vendas", telefone: "5541988887777", status: "Conectado" }]);
    whatsapp.enfileirarMensagem.mockResolvedValue({ ok: true, valor: {} });
    const aoMudar = vi.fn();
    render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={vi.fn()} aoMudar={aoMudar} />
      </Tela>,
    );

    expect(await screen.findByText("ENC-000001 · Ana Cliente")).toBeInTheDocument();
    expect(screen.getByText(/CR-000001/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Avisar pelo WhatsApp" }));
    const aviso = await screen.findByRole("dialog", { name: "Avisar pelo WhatsApp" });
    expect(within(aviso).getByText("Ana Cliente", { selector: "strong" })).toBeInTheDocument();
    expect(within(aviso).getByRole("textbox", { name: "Mensagem" })).toHaveValue("Olá, Ana Cliente! Sua encomenda ENC-000001 está pronta.");
    expect(await within(aviso).findByText("Sai pelo número Vendas.")).toBeInTheDocument();
    await userEvent.click(within(aviso).getByRole("button", { name: "Enviar" }));
    await waitFor(() =>
      expect(whatsapp.enfileirarMensagem).toHaveBeenCalledWith({ numeroId: "n1", destino: "41999990000", texto: "Olá, Ana Cliente! Sua encomenda ENC-000001 está pronta.", fotos: [] }),
    );

    await userEvent.click(screen.getByRole("button", { name: "Cancelar encomenda" }));
    await userEvent.click(screen.getByLabelText(/Dar entrada no estoque/));
    await userEvent.type(screen.getByLabelText("Motivo do cancelamento"), "Desistiu");
    await userEvent.click(screen.getAllByRole("button", { name: "Cancelar encomenda" }).at(-1)!);

    await waitFor(() => expect(api.cancelarEncomenda).toHaveBeenCalledWith("e1", "Desistiu", true));
    expect(aoMudar).toHaveBeenCalledOnce();
    expect(await screen.findByText(/Cancelada em 17\/11\/2026: Desistiu/)).toBeInTheDocument();
  });

  it("volta pelo botão à esquerda e registra a produção no cartão da peça", async () => {
    const emProducao = umaEncomenda({ status: "EmProducao", itens: umaEncomenda().itens.map((i) => ({ ...i, fabricada: 1, disponivel: 1 })) });
    api.obterEncomenda.mockResolvedValue({ registro: emProducao, status: 200 });
    api.registrarProducao.mockResolvedValue({ ok: true, registro: umaEncomenda({ status: "EmProducao" }) });
    const aoFechar = vi.fn();
    const aoMudar = vi.fn();
    render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={aoFechar} aoMudar={aoMudar} />
      </Tela>,
    );

    await userEvent.type(await screen.findByLabelText("Fabricou agora de R1 P"), "1");
    await userEvent.click(screen.getByRole("button", { name: "Registrar produção" }));
    await waitFor(() => expect(api.registrarProducao).toHaveBeenCalledWith("e1", [{ itemDeEncomendaId: "i1", quantidade: 1 }]));
    expect(aoMudar).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(aoFechar).toHaveBeenCalledOnce();
  });

  it("encomenda com entrega não oferece cancelar, e a entregue não oferece nada", async () => {
    api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda({ status: "EmProducao", itens: umaEncomenda().itens.map((i) => ({ ...i, entregue: 1, disponivel: 2 })) }), status: 200 });
    const { unmount } = render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={vi.fn()} aoMudar={vi.fn()} />
      </Tela>,
    );

    await screen.findByText("ENC-000001 · Ana Cliente");
    expect(screen.queryByRole("button", { name: "Cancelar encomenda" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entregar" })).toBeInTheDocument();
    unmount();

    api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda({ status: "Entregue", itens: umaEncomenda().itens.map((i) => ({ ...i, entregue: i.solicitada, disponivel: 0 })) }), status: 200 });
    render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={vi.fn()} aoMudar={vi.fn()} />
      </Tela>,
    );
    await screen.findByText("ENC-000001 · Ana Cliente");
    expect(screen.queryByRole("button", { name: "Entregar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar produção" })).not.toBeInTheDocument();
  });

  it("sem telefone, o aviso por WhatsApp explica por que não dá", async () => {
    api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda({ clienteTelefone: null }), status: 200 });
    render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={vi.fn()} aoMudar={vi.fn()} />
      </Tela>,
    );

    expect(await screen.findByRole("button", { name: "Avisar pelo WhatsApp" })).toHaveAttribute("aria-disabled", "true");
  });
});

describe("totais da lista de encomendas", () => {
  it("mostra o que está em andamento, o atraso, o alerta e o que falta entregar", () => {
    render(<TotaisDasEncomendas totais={{ emAndamento: 5, atrasadas: 2, proximas: 1, pecasAEntregar: 12, valorAEntregar: 600 }} />);

    const totais = screen.getByLabelText("Totais da lista");
    expect(totais).toHaveTextContent("Em andamento5");
    expect(totais).toHaveTextContent("Atrasadas2");
    expect(totais).toHaveTextContent("R$ 600,00");
    expect(totais).toHaveTextContent("12 peças");
  });
});

describe("encomendas de outros clientes na entrega", () => {
  it("só entram as de outro cliente com peça pronta e não entregue, da mais antiga para a mais nova", async () => {
    const { prontasDeOutrosClientes } = await import("@/features/encomendas/registros/valores");
    const e = (extra: object) => ({ id: "x", numero: 1, dataDoPedido: "2026-11-10", clienteId: "c2", status: "Pronta", fabricadas: 2, entregues: 0, ...extra }) as never;

    const lista = prontasDeOutrosClientes(
      [
        e({ id: "nova", numero: 5, dataDoPedido: "2026-11-20" }),
        e({ id: "antiga", numero: 2, dataDoPedido: "2026-11-12" }),
        e({ id: "mesmo-cliente", clienteId: "c1" }),
        e({ id: "a-propria", clienteId: "c3" }),
        e({ id: "sem-peca", fabricadas: 2, entregues: 2 }),
        e({ id: "entregue", status: "Entregue" }),
        e({ id: "cancelada", status: "Cancelada" }),
      ],
      "c1",
      "a-propria",
    );

    expect(lista.map((x: { id: string }) => x.id)).toEqual(["antiga", "nova"]);
  });
});

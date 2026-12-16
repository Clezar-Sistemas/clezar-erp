// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NavegacaoProvider } from "@/app/navegacao";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { Encomenda } from "@/features/encomendas/registros/api";

const api = vi.hoisted(() => ({
  carregarEncomendas: vi.fn(),
  obterEncomenda: vi.fn(),
  registrarEncomenda: vi.fn(),
  editarEncomenda: vi.fn(),
  carregarClientesParaEdicao: vi.fn(),
  registrarProducao: vi.fn(),
  entregarEncomendas: vi.fn(),
  cancelarEncomenda: vi.fn(),
  carregarTotaisDeEncomendas: vi.fn(),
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
const { TelaDeProducao } = await import("@/features/encomendas/producao/TelaDeProducao");
const { TotaisDasEncomendas } = await import("@/features/encomendas/registros/TotaisDasEncomendas");

function Tela({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>
        <NavegacaoProvider inicial="encomendas">{children}</NavegacaoProvider>
      </ConfirmacaoProvider>
    </ToastProvider>
  );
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
  api.carregarClientesParaEdicao.mockResolvedValue({ itens: [{ id: "c1", nome: "Ana Cliente", ativo: true }], total: 1 });
  api.obterTamanhosDasGrades.mockResolvedValue(["P", "M", "G"]);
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
    // Sem sinal lançado, a janela pergunta pelo pagamento, que é opcional.
    await userEvent.click(within(await screen.findByRole("dialog", { name: "Meio de pagamento" })).getByRole("button", { name: "Registrar sem pagamento" }));

    await waitFor(() => expect(api.registrarEncomenda).toHaveBeenCalledWith(expect.objectContaining({ itens: [{ skuId: "s-p", quantidade: 2, precoUnitario: "50.00", doEstoque: false }] })));
  });

  it("registrando sem sinal lançado, a janela aceita pagar só uma parte", async () => {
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
    const janela = await screen.findByRole("dialog", { name: "Meio de pagamento" });
    await userEvent.click(within(janela).getByRole("radio", { name: "Dinheiro" }));
    await userEvent.click(within(janela).getByRole("button", { name: "Avançar para valor" }));
    const etapa = screen.getByRole("dialog", { name: "Valor recebido" });
    await userEvent.clear(within(etapa).getByLabelText("Valor recebido"));
    await userEvent.type(within(etapa).getByLabelText("Valor recebido"), "30");
    await userEvent.click(within(etapa).getByRole("button", { name: "Registrar encomenda" }));

    await waitFor(() => expect(api.registrarEncomenda).toHaveBeenCalledWith(expect.objectContaining({ pagamentos: [expect.objectContaining({ meioDePagamentoId: expect.any(String) })] })));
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
    // Sem sinal lançado, a janela pergunta pelo pagamento, que é opcional.
    await userEvent.click(within(await screen.findByRole("dialog", { name: "Meio de pagamento" })).getByRole("button", { name: "Registrar sem pagamento" }));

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
  it("lança o que ficou pronto, recusa passar do pedido e salva de uma vez", async () => {
    const encomenda = umaEncomenda({ status: "Aberta", itens: umaEncomenda().itens.map((i) => ({ ...i, fabricada: 1, disponivel: 1 })) });
    api.carregarEncomendas.mockImplementation(async ({ filtros }: { filtros: { status: string } }) => ({ itens: filtros.status === "Aberta" ? [{ id: "e1" }] : [], total: 1 }));
    api.obterEncomenda.mockResolvedValue({ registro: encomenda, status: 200 });
    api.registrarProducao.mockResolvedValue({ ok: true, registro: encomenda });
    render(
      <Tela>
        <TelaDeProducao />
      </Tela>,
    );

    const campo = await screen.findByLabelText(/^Ficou pronto de .* P na ENC-000001/);
    expect(screen.getByRole("button", { name: "Marcar como iniciada" })).toBeInTheDocument();
    await userEvent.type(campo, "50");
    expect(screen.getByRole("button", { name: "Salvar produção" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.clear(campo);
    await userEvent.type(campo, "2");
    await userEvent.click(screen.getByRole("button", { name: "Salvar produção" }));

    await waitFor(() => expect(api.registrarProducao).toHaveBeenCalledWith("e1", [{ itemDeEncomendaId: "i1", quantidade: 2 }]));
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

  it("volta pelo botão à esquerda, e a produção é lançada na tela própria", async () => {
    api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda({ status: "EmProducao" }), status: 200 });
    const aoFechar = vi.fn();
    render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={aoFechar} aoMudar={vi.fn()} />
      </Tela>,
    );

    expect(await screen.findByRole("button", { name: "Registrar o que ficou pronto" })).toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: "Fazer a venda" })).toBeInTheDocument();
    unmount();

    api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda({ status: "Entregue", itens: umaEncomenda().itens.map((i) => ({ ...i, entregue: i.solicitada, disponivel: 0 })) }), status: 200 });
    render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={vi.fn()} aoMudar={vi.fn()} />
      </Tela>,
    );
    await screen.findByText("ENC-000001 · Ana Cliente");
    expect(screen.queryByRole("button", { name: "Fazer a venda" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar o que ficou pronto" })).not.toBeInTheDocument();
  });

  it("abre já em edição: as operações esperam o salvar e sair pergunta antes", async () => {
    api.obterEncomenda.mockResolvedValue({ registro: umaEncomenda(), status: 200 });
    api.editarEncomenda.mockResolvedValue({ ok: true, registro: umaEncomenda({ versao: 2, observacao: "Embrulhar" }) });
    const aoFechar = vi.fn();
    render(
      <Tela>
        <DetalheDaEncomenda encomendaId="e1" aoFechar={aoFechar} aoMudar={vi.fn()} />
      </Tela>,
    );

    const salvar = await screen.findByRole("button", { name: "Salvar alterações" });
    expect(salvar).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Observação (opcional)"), "Embrulhar");
    expect(screen.getByRole("button", { name: "Cancelar encomenda" })).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await userEvent.click(await screen.findByRole("button", { name: "Continuar editando" }));
    expect(aoFechar).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(api.editarEncomenda).toHaveBeenCalledWith("e1", expect.objectContaining({ observacao: "Embrulhar", versao: 1 })));
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancelar encomenda" })).not.toHaveAttribute("aria-disabled", "true"));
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

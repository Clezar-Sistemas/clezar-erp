// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { Ficha } from "@/features/fichas/registros/api";

const api = vi.hoisted(() => ({
  carregarFichas: vi.fn(),
  obterFicha: vi.fn(),
  registrarFicha: vi.fn(),
  acertarFicha: vi.fn(),
  cancelarFicha: vi.fn(),
  carregarTotaisDeFichas: vi.fn(),
  carregarEmAbertoPorRevendedor: vi.fn(),
  carregarRevendedoresParaFicha: vi.fn(),
  carregarMeiosParaFicha: vi.fn(),
  buscarProdutosParaFicha: vi.fn(),
  obterConfiguracaoParaFicha: vi.fn(),
}));

vi.mock("@/features/fichas/registros/api", () => api);

const { NovaFicha } = await import("@/features/fichas/registros/NovaFicha");
const { AcertarFicha } = await import("@/features/fichas/registros/AcertarFicha");
const { DetalheDaFicha } = await import("@/features/fichas/registros/DetalheDaFicha");
const { TotaisDasFichas } = await import("@/features/fichas/registros/TotaisDasFichas");
const { EmAbertoPorRevendedor } = await import("@/features/fichas/registros/EmAbertoPorRevendedor");

function Tela({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmacaoProvider>{children}</ConfirmacaoProvider>
    </ToastProvider>
  );
}

function umaFicha(sobre: Partial<Ficha> = {}): Ficha {
  return {
    versao: 1,
    id: "f1", numero: 1, referencia: "FIC-000001", dataDeEnvio: "2026-11-16", prazoDeAcerto: "2026-12-16", comissaoPercentual: 10, revendedorId: "r1", revendedor: "Maria Revendedora", status: "Aberta",
    atrasada: false, observacao: null, canceladaEm: null, motivoDoCancelamento: null, emPoder: 10, valorEmPoder: 400,
    itens: [
      { id: "i1", ordem: 1, skuId: "s-p", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "P", enviada: 6, vendida: 0, devolvida: 0, transferida: 0, saldo: 6, precoUnitario: 40, imagemUrl: null },
      { id: "i2", ordem: 2, skuId: "s-m", produtoId: "p1", referencia: "R1", produto: "Pijama", tamanho: "M", enviada: 4, vendida: 0, devolvida: 0, transferida: 0, saldo: 4, precoUnitario: 40, imagemUrl: null },
    ],
    acertos: [],
    ...sobre,
  };
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  api.obterConfiguracaoParaFicha.mockResolvedValue({ permitirVendaSemEstoque: false, avisarVendaSemEstoque: true, destacarTamanhosSemEstoque: true, identificacaoNoAviso: "Referencia" as const, diasDeAlertaDeEncomenda: 3, mensagemDeEncomendaParcial: "", mensagemDeEncomendaConcluida: "" });
  api.carregarRevendedoresParaFicha.mockResolvedValue({ itens: [{ id: "r1", nome: "Maria Revendedora", ativo: true }], total: 1 });
  api.carregarEmAbertoPorRevendedor.mockResolvedValue([]);
  api.carregarMeiosParaFicha.mockResolvedValue({ itens: [{ id: "m1", nome: "Dinheiro", tipo: "Dinheiro", contaBancaria: "Caixa", aceitaParcelas: false, ativo: true }], total: 1 });
  api.buscarProdutosParaFicha.mockResolvedValue([
    { produtoId: "p1", referencia: "R1", nome: "Pijama", imagemUrl: null, precoVarejo: 50, precoAtacado: 40, tamanhos: [{ skuId: "s-p", tamanho: "P", saldo: 10 }, { skuId: "s-m", tamanho: "M", saldo: 5 }] },
  ]);
});

async function escolher(rotulo: string, opcao: string) {
  await userEvent.click(screen.getByLabelText(rotulo));
  await userEvent.click(await screen.findByRole("option", { name: opcao }));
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

describe("nova ficha", () => {
  it("escolhe o revendedor, busca o produto, digita as quantidades e envia sem comissão", async () => {
    api.registrarFicha.mockResolvedValue({ ok: true, registro: umaFicha() });
    const aoRegistrada = vi.fn();
    render(
      <Tela>
        <NovaFicha aoRegistrada={aoRegistrada} />
      </Tela>,
    );

    await escolher("Revendedor", "Maria Revendedora");
    await lancarItem("P", "6");
    await lancarItem("M", "4");
    expect(await screen.findByLabelText("Quantidade de R1 P")).toHaveValue("6");
    expect(screen.getByText("R$ 400,00", { selector: "dd" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Comissão/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Enviar ficha" }));

    await waitFor(() => expect(api.registrarFicha).toHaveBeenCalledOnce());
    expect(api.registrarFicha).toHaveBeenCalledWith(
      expect.objectContaining({
        revendedorId: "r1",
        comissaoPercentual: 0,
        itens: [{ skuId: "s-p", quantidade: 6 }, { skuId: "s-m", quantidade: 4 }],
      }),
    );
    expect(aoRegistrada).toHaveBeenCalledOnce();
  });

  it("avisa e não envia para revendedor que já tem ficha em aberto", async () => {
    api.carregarEmAbertoPorRevendedor.mockResolvedValue([{ revendedorId: "r1", revendedor: "Maria Revendedora", fichas: 1, atrasadas: 0, pecasEmPoder: 3, valorEmPoder: 120, fichaMaisAntiga: "2026-11-16" }]);
    render(
      <Tela>
        <NovaFicha aoRegistrada={vi.fn()} revendedorInicial="r1" />
      </Tela>,
    );

    expect((await screen.findAllByText(/já tem uma ficha em aberto/)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Enviar ficha" })).toHaveAttribute("aria-disabled", "true");
  });

  it("não envia sem revendedor nem peça, e diz o que falta", async () => {
    render(
      <Tela>
        <NovaFicha aoRegistrada={vi.fn()} />
      </Tela>,
    );

    const enviar = screen.getByRole("button", { name: "Enviar ficha" });
    expect(enviar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(enviar);
    expect(api.registrarFicha).not.toHaveBeenCalled();
  });

  it("sem saldo e sem permissão de vender sem estoque, o botão já avisa o motivo e nada vai ao servidor", async () => {
    const aoRegistrada = vi.fn();
    render(
      <Tela>
        <NovaFicha aoRegistrada={aoRegistrada} />
      </Tela>,
    );
    await escolher("Revendedor", "Maria Revendedora");
    await lancarItem("P", "1");
    await lancarItem("M", "9");

    const enviar = screen.getByRole("button", { name: "Enviar ficha" });
    expect(enviar).toHaveAttribute("aria-disabled", "true");
    expect(enviar).toHaveAccessibleDescription(/R1 com só 5 em estoque no tamanho M/);
    await userEvent.click(enviar);
    expect(api.registrarFicha).not.toHaveBeenCalled();
    expect(aoRegistrada).not.toHaveBeenCalled();
  });
});

describe("acerto da ficha", () => {
  function abrir(aoAcertada = vi.fn(), ficha: Ficha = umaFicha()) {
    render(
      <Tela>
        <AcertarFicha ficha={ficha} aoFechar={vi.fn()} aoAcertada={aoAcertada} />
      </Tela>,
    );
    return aoAcertada;
  }

  it("mostra o resumo com a comissão e envia o vendido, o devolvido e o restante a receber com vencimento", async () => {
    api.acertarFicha.mockResolvedValue({ ok: true, registro: { ficha: umaFicha({ status: "Parcial" }), vendaId: "v1", novaFichaId: null } });
    const aoAcertada = abrir();

    await userEvent.type(screen.getByLabelText("Vendeu de R1 P"), "3");
    await userEvent.type(screen.getByLabelText("Devolveu de R1 P"), "2");

    const resumo = screen.getByLabelText("Resumo do acerto");
    expect(resumo).toHaveTextContent("R$ 120,00");
    expect(resumo).toHaveTextContent("-R$ 12,00");
    expect(resumo).toHaveTextContent("R$ 108,00");
    expect(screen.getByRole("status")).toHaveTextContent("Fica a receber R$ 108,00");

    // Sem pagar nada agora, o restante precisa de data.
    const registrar = screen.getByRole("button", { name: "Registrar acerto" });
    expect(registrar).toHaveAttribute("aria-disabled", "true");
    fireEvent.change(await screen.findByLabelText("O restante será pago até"), { target: { value: "2026-12-20" } });
    await userEvent.click(screen.getByRole("button", { name: "Registrar acerto" }));

    await waitFor(() => expect(api.acertarFicha).toHaveBeenCalledOnce());
    expect(api.acertarFicha).toHaveBeenCalledWith("f1", expect.objectContaining({ itens: [{ itemDeFichaId: "i1", vendida: 3, devolvida: 2 }], pagamentos: [], vencimentoDoRestante: "2026-12-20", novaFicha: { prazoDeAcerto: null, comissaoPercentual: 0, itens: [] } }));
    expect(aoAcertada).toHaveBeenCalledOnce();
  });

  it("não deixa vendida mais devolvida passar do que está com o revendedor", async () => {
    abrir();

    await userEvent.type(screen.getByLabelText("Vendeu de R1 P"), "5");
    await userEvent.type(screen.getByLabelText("Devolveu de R1 P"), "2");

    const registrar = screen.getByRole("button", { name: "Registrar acerto" });
    expect(registrar).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(registrar);
    expect(api.acertarFicha).not.toHaveBeenCalled();
  });

  it("devolver sem vender não pede pagamento nem vencimento", async () => {
    api.acertarFicha.mockResolvedValue({ ok: true, registro: { ficha: umaFicha({ status: "Parcial" }), vendaId: null, novaFichaId: null } });
    abrir();

    await userEvent.type(screen.getByLabelText("Devolveu de R1 P"), "6");
    await userEvent.click(screen.getByRole("button", { name: "Registrar acerto" }));

    await waitFor(() => expect(api.acertarFicha).toHaveBeenCalledOnce());
    expect(api.acertarFicha).toHaveBeenCalledWith("f1", expect.objectContaining({ itens: [{ itemDeFichaId: "i1", vendida: 0, devolvida: 6 }], pagamentos: [], vencimentoDoRestante: null }));
  });

  it("diz que a ficha encerra e que o que fica abre outra, sem precisar marcar nada", async () => {
    api.acertarFicha.mockResolvedValue({ ok: true, registro: { ficha: umaFicha({ status: "Finalizada" }), vendaId: null, novaFichaId: "f2" } });
    abrir();

    await userEvent.type(screen.getByLabelText("Devolveu de R1 P"), "1");
    expect(screen.getByText("FIC-000001 será encerrada e uma nova ficha abre com 9 peças.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Registrar acerto" }));

    await waitFor(() => expect(api.acertarFicha).toHaveBeenCalledOnce());
    expect(api.acertarFicha).toHaveBeenCalledWith("f1", expect.objectContaining({ novaFicha: { prazoDeAcerto: null, comissaoPercentual: 0, itens: [] } }));
  });

  it("devolvendo tudo, a ficha só encerra: não abre outra", async () => {
    api.acertarFicha.mockResolvedValue({ ok: true, registro: { ficha: umaFicha({ status: "Finalizada" }), vendaId: null, novaFichaId: null } });
    abrir();

    await userEvent.type(screen.getByLabelText("Devolveu de R1 P"), "6");
    await userEvent.type(screen.getByLabelText("Devolveu de R1 M"), "4");
    expect(screen.getByText("FIC-000001 será encerrada.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Prazo de acerto da nova ficha/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Registrar acerto" }));

    await waitFor(() => expect(api.acertarFicha).toHaveBeenCalledOnce());
    expect(api.acertarFicha).toHaveBeenCalledWith("f1", expect.objectContaining({ novaFicha: null }));
  });

  it("a recusa do servidor aparece como aviso", async () => {
    api.acertarFicha.mockResolvedValue({ ok: false, erro: "A ficha já está finalizada: não há peça com o revendedor." });
    abrir();

    await userEvent.type(screen.getByLabelText("Devolveu de R1 P"), "1");
    await userEvent.click(screen.getByRole("button", { name: "Registrar acerto" }));

    expect(await screen.findByText(/já está finalizada/)).toBeInTheDocument();
  });
});

describe("detalhe da ficha", () => {
  it("mostra itens e acertos, e cancela a ficha aberta com o motivo", async () => {
    api.obterFicha.mockResolvedValue({ registro: umaFicha(), status: 200 });
    api.cancelarFicha.mockResolvedValue({ ok: true, registro: umaFicha({ status: "Cancelada", motivoDoCancelamento: "Desistiu", canceladaEm: "2026-11-17", emPoder: 0 }) });
    const aoMudar = vi.fn();
    render(
      <Tela>
        <DetalheDaFicha fichaId="f1" aoFechar={vi.fn()} aoMudar={aoMudar} />
      </Tela>,
    );

    expect(await screen.findByText("FIC-000001 · Maria Revendedora")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar alterações" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar ficha" }));
    await userEvent.type(screen.getByLabelText("Motivo do cancelamento"), "Desistiu");
    await userEvent.click(screen.getAllByRole("button", { name: "Cancelar ficha" }).at(-1)!);

    await waitFor(() => expect(api.cancelarFicha).toHaveBeenCalledWith("f1", "Desistiu"));
    expect(aoMudar).toHaveBeenCalledOnce();
    expect(await screen.findByText(/Cancelada em 17\/11\/2026: Desistiu/)).toBeInTheDocument();
  });

  it("ficha parcial não oferece cancelar, só acertar; a finalizada, nenhum dos dois", async () => {
    api.obterFicha.mockResolvedValue({ registro: umaFicha({ status: "Parcial", acertos: [{ id: "a1", data: "2026-11-17", vendidas: 3, devolvidas: 2, mantidas: 0, vendaId: "v1", vendaReferencia: "VEN-000001", vendaCancelada: false, novaFichaId: null, novaFichaReferencia: null, observacao: null }] }), status: 200 });
    const { unmount } = render(
      <Tela>
        <DetalheDaFicha fichaId="f1" aoFechar={vi.fn()} aoMudar={vi.fn()} />
      </Tela>,
    );

    await screen.findByText("FIC-000001 · Maria Revendedora");
    expect(screen.queryByRole("button", { name: "Cancelar ficha" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Acertar" })).toBeInTheDocument();
    expect(screen.getByText(/VEN-000001/)).toBeInTheDocument();
    unmount();

    api.obterFicha.mockResolvedValue({ registro: umaFicha({ status: "Finalizada", emPoder: 0 }), status: 200 });
    render(
      <Tela>
        <DetalheDaFicha fichaId="f1" aoFechar={vi.fn()} aoMudar={vi.fn()} />
      </Tela>,
    );
    await screen.findByText("FIC-000001 · Maria Revendedora");
    expect(screen.queryByRole("button", { name: "Acertar" })).not.toBeInTheDocument();
  });
});

describe("totais e relatório", () => {
  it("mostra as fichas em aberto, as atrasadas e o que está com os revendedores", () => {
    render(<TotaisDasFichas totais={{ emAberto: 3, atrasadas: 1, pecasEmPoder: 8, valorEmPoder: 320 }} />);

    const totais = screen.getByLabelText("Totais da lista");
    expect(totais).toHaveTextContent("3 fichas");
    expect(totais).toHaveTextContent("R$ 320,00");
    expect(totais).toHaveTextContent("8 peças");
  });

  it("lista o que está com cada revendedor", async () => {
    api.carregarEmAbertoPorRevendedor.mockResolvedValue([{ revendedorId: "r1", revendedor: "Maria Revendedora", fichas: 2, atrasadas: 1, pecasEmPoder: 12, valorEmPoder: 480, fichaMaisAntiga: "2026-10-01" }]);
    render(
      <Tela>
        <EmAbertoPorRevendedor />
      </Tela>,
    );

    expect(await screen.findByText("Maria Revendedora")).toBeInTheDocument();
    expect(screen.getByText("R$ 480,00")).toBeInTheDocument();
    expect(screen.getByText("01/10/2026")).toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { agruparPorDia, diasDaJanela, faixaDaJanela, inicioDaJanela, pontosDoDia, situacaoNoCalendario, somarDias } from "@/features/encomendas/calendario/calendario";
import { CalendarioDeEntregas } from "@/features/encomendas/calendario/CalendarioDeEntregas";
import { sugerir, useSugestao } from "@/shared/lib/sugestoes";
import { AtalhosProvider } from "@/app/atalhos";
import { NavegacaoProvider, useAbas } from "@/app/navegacao";
import { ConfirmacaoProvider } from "@/shared/ui/Confirmacao";
import { ToastProvider } from "@/shared/ui/Toasts";
import type { EncomendaResumo } from "@/features/encomendas/registros/api";

const hojeFalso = "2026-11-24"; // terça

const encomenda = (extra: Partial<EncomendaResumo>): EncomendaResumo =>
  ({ id: "e1", numero: 1, referencia: "ENC-000001", dataDoPedido: "2026-11-01", previsaoDeEntrega: "2026-11-26", clienteId: "c1", cliente: "Maria", status: "Aberta", prazo: "NoPrazo", pedidas: 10, fabricadas: 0, entregues: 0, total: 100, ...extra }) as EncomendaResumo;

describe("calendário de entregas: lógica", () => {
  it("a janela começa no domingo da semana anterior e tem cinco semanas", () => {
    const inicio = inicioDaJanela(hojeFalso);
    expect(inicio).toBe("2026-11-15");
    const dias = diasDaJanela(inicio);
    expect(dias).toHaveLength(35);
    expect(dias[0]!.iso).toBe("2026-11-15");
    expect(dias[34]!.iso).toBe("2026-12-19");
    expect(dias.find((d) => d.iso === "2026-12-01")!.inicioDeMes).toBe(true);
    expect(faixaDaJanela(inicio)).toBe("15 de nov – 19 de dez de 2026");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("a situação vira ponto: atrasada pesa mais; entregue e cancelada somem", () => {
    expect(situacaoNoCalendario({ status: "Aberta", prazo: "NoPrazo", pedidas: 5, fabricadas: 0 })).toBe("novo");
    expect(situacaoNoCalendario({ status: "EmProducao", prazo: "NoPrazo", pedidas: 5, fabricadas: 0 })).toBe("producao");
    expect(situacaoNoCalendario({ status: "EmProducao", prazo: "NoPrazo", pedidas: 5, fabricadas: 2 })).toBe("parcial");
    expect(situacaoNoCalendario({ status: "Pronta", prazo: "NoPrazo", pedidas: 5, fabricadas: 5 })).toBe("pronta");
    expect(situacaoNoCalendario({ status: "Aberta", prazo: "Atrasada", pedidas: 5, fabricadas: 0 })).toBe("atrasada");
    expect(situacaoNoCalendario({ status: "Entregue", prazo: "NoPrazo", pedidas: 5, fabricadas: 5 })).toBeNull();
    expect(situacaoNoCalendario({ status: "Cancelada", prazo: "NoPrazo", pedidas: 5, fabricadas: 0 })).toBeNull();
  });

  it("agrupa por dia da previsão e mostra cada situação uma vez, a mais urgente primeiro", () => {
    const grupos = agruparPorDia([
      encomenda({ id: "a", previsaoDeEntrega: "2026-11-26" }),
      encomenda({ id: "b", previsaoDeEntrega: "2026-11-26", prazo: "Atrasada" }),
      encomenda({ id: "c", previsaoDeEntrega: "2026-11-26", status: "Pronta" }),
      encomenda({ id: "d", previsaoDeEntrega: "2026-11-27", status: "Entregue" }),
    ]);
    expect(grupos.get("2026-11-26")).toHaveLength(3);
    expect(grupos.has("2026-11-27")).toBe(false);
    expect(pontosDoDia(grupos.get("2026-11-26")!)).toEqual(["atrasada", "novo", "pronta"]);
  });
});

describe("sugestões entre telas", () => {
  it("a sugestão deixada antes da tela abrir chega a ela uma vez; depois, chega na hora", () => {
    sugerir("teste.data", "2026-12-01");
    const recebidas: string[] = [];
    const primeira = renderHook(() => useSugestao("teste.data", (v) => recebidas.push(v)));
    expect(recebidas).toEqual(["2026-12-01"]);
    primeira.unmount();
    const segunda = renderHook(() => useSugestao("teste.data", (v) => recebidas.push(v)));
    expect(recebidas).toEqual(["2026-12-01"]); // já foi usada
    sugerir("teste.data", "2026-12-02");
    expect(recebidas).toEqual(["2026-12-01", "2026-12-02"]);
    segunda.unmount();
  });
});

vi.mock("@/features/encomendas/registros/api", async (importar) => {
  const real = await importar<typeof import("@/features/encomendas/registros/api")>();
  return { ...real, carregarEncomendas: vi.fn() };
});
import { carregarEncomendas } from "@/features/encomendas/registros/api";

function Rota() {
  const { abas, ativaId } = useAbas();
  return <p data-testid="rota">{abas.find((a) => a.id === ativaId)?.rota}</p>;
}

describe("CalendarioDeEntregas", () => {
  function montar(itens: EncomendaResumo[]) {
    vi.mocked(carregarEncomendas).mockResolvedValue({ itens, total: itens.length });
    return render(
      <ToastProvider>
        <ConfirmacaoProvider>
          <AtalhosProvider>
            <NavegacaoProvider inicial="inicio">
              <Rota />
              <CalendarioDeEntregas />
            </NavegacaoProvider>
          </AtalhosProvider>
        </ConfirmacaoProvider>
      </ToastProvider>,
    );
  }

  it("mostra as encomendas do dia clicado e abre a lista", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 24, 10));
    montar([encomenda({ previsaoDeEntrega: "2026-11-26", status: "EmProducao", fabricadas: 3 })]);
    const dia = await screen.findByRole("button", { name: "26/11/2026, 1 encomenda" });
    await userEvent.setup({ advanceTimers: () => undefined }).click(dia);
    const painel = screen.getByRole("region", { name: "Encomendas do dia" });
    expect(within(painel).getByText(/ENC-000001 · Maria/)).toBeInTheDocument();
    expect(within(painel).getByText("Fabricado parcialmente")).toBeInTheDocument();
    expect(within(painel).getByRole("button", { name: /ENC-000001 · Maria/ })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("mostra duas entregas do dia pelo nome do cliente e resume o resto", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 24, 10));
    montar(["Maria", "Joana", "Rita"].map((cliente, i) => encomenda({ id: `e${i}`, cliente })));
    const dia = await screen.findByRole("button", { name: "26/11/2026, 3 encomendas" });
    const celula = dia.parentElement!;
    expect(within(celula).getByText("Maria")).toBeInTheDocument();
    expect(within(celula).getByText("Joana")).toBeInTheDocument();
    expect(within(celula).queryByText("Rita")).not.toBeInTheDocument();
    expect(within(celula).getByText("+1 mais")).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("rolar corre as semanas no mês e os dias na semana, a cada linha ou coluna inteira que passa", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 24, 10));
    // O jsdom não calcula posições: cada linha mede 100 e cada coluna, 80.
    const medida = (propriedade: "offsetTop" | "offsetLeft", tamanho: number) =>
      vi.spyOn(HTMLElement.prototype, propriedade, "get").mockImplementation(function (this: HTMLElement) {
        return [...(this.closest(".overflow-auto, .overflow-y-auto")?.querySelectorAll("[data-passo]") ?? [])].indexOf(this) * tamanho;
      });
    const topo = medida("offsetTop", 100);
    const lado = medida("offsetLeft", 80);
    montar([]);
    const grade = (await screen.findByRole("button", { name: "15/11/2026" })).closest<HTMLElement>(".overflow-y-auto")!;
    expect(grade.scrollTop).toBe(200); // parada nas semanas visíveis, com duas de folga em cima
    grade.scrollTop = 250;
    fireEvent.scroll(grade);
    expect(screen.getByText("15 de nov – 19 de dez de 2026")).toBeInTheDocument(); // meia linha ainda não troca
    grade.scrollTop = 330;
    fireEvent.scroll(grade);
    expect(screen.getByText("22 de nov – 26 de dez de 2026")).toBeInTheDocument();
    expect(grade.scrollTop).toBe(230); // o que passou da linha continua à vista

    await userEvent.setup({ advanceTimers: () => undefined }).click(screen.getByRole("button", { name: "Semana" }));
    expect(screen.getByText("22 de nov – 28 de nov de 2026")).toBeInTheDocument();
    const quadro = screen.getByRole("table").parentElement!;
    quadro.scrollLeft = 240;
    fireEvent.scroll(quadro);
    expect(screen.getByText("23 de nov – 29 de nov de 2026")).toBeInTheDocument();
    expect(quadro.scrollLeft).toBe(160);
    topo.mockRestore();
    lado.mockRestore();
    vi.useRealTimers();
  });

  it("o + do dia oferece venda, ficha e encomenda; a encomenda abre a tela de nova encomenda", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 24, 10));
    montar([]);
    await screen.findByRole("button", { name: "26/11/2026" });
    const usuario = userEvent.setup({ advanceTimers: () => undefined });
    await usuario.click(screen.getByRole("button", { name: "Criar em 26/11/2026" }));
    const menu = screen.getByRole("menu", { name: "Criar em 26/11/2026" });
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Nova venda", "Nova ficha", "Nova encomenda"]);
    await usuario.click(within(menu).getByRole("menuitem", { name: "Nova encomenda" }));
    await waitFor(() => expect(screen.getByTestId("rota")).toHaveTextContent("encomendas/encomendas/nova"));
    vi.useRealTimers();
  });
});

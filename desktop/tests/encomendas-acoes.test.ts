import { describe, expect, it } from "vitest";
import { situacaoDaEncomenda } from "@/features/encomendas/registros/valores";

const encomenda = { status: "Aberta" as const, pedidas: 5, fabricadas: 0, entregues: 0, producaoIniciadaEm: null };

describe("ações da encomenda no menu", () => {
  it("aberta pode ir para produção, mas não entregar", () => {
    const s = situacaoDaEncomenda(encomenda);

    expect(s.motivoParaNaoIniciar).toBeUndefined();
    expect(s.motivoParaNaoEntregar).toBeDefined();
    expect(s.podeVoltarParaAberta).toBe(false);
  });

  it("colocada em produção pode voltar para aberta", () => {
    const s = situacaoDaEncomenda({ ...encomenda, status: "EmProducao", producaoIniciadaEm: "2026-12-08" });

    expect(s.podeVoltarParaAberta).toBe(true);
    expect(s.motivoParaNaoIniciar).toBeDefined();
  });

  it("com entrega não se cancela", () => {
    expect(situacaoDaEncomenda({ ...encomenda, status: "EmProducao", fabricadas: 2, entregues: 1 }).motivoParaNaoCancelar).toBeDefined();
  });

  it("encerrada não aceita nenhuma operação", () => {
    const s = situacaoDaEncomenda({ ...encomenda, status: "Cancelada" });

    expect([s.motivoParaNaoIniciar, s.motivoParaNaoProduzir, s.motivoParaNaoEntregar, s.motivoParaNaoAvisar, s.motivoParaNaoCancelar].every(Boolean)).toBe(true);
  });
});

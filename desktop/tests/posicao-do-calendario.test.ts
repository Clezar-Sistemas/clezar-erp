import { describe, expect, it } from "vitest";
import { posicaoDoCalendario } from "@/shared/inputs/posicaoDoCalendario";

describe("onde o calendário do campo de data abre", () => {
  const campo = { top: 500, bottom: 540 };

  it("abaixo quando cabe antes do limite", () => {
    expect(posicaoDoCalendario(campo, 400, 1000)).toBeUndefined();
  });

  it("acima quando embaixo passaria do rodapé", () => {
    expect(posicaoDoCalendario(campo, 400, 700)).toBe(-406);
  });

  it("sem caber em nenhum lado, termina no limite e não sai pelo alto", () => {
    expect(posicaoDoCalendario({ top: 300, bottom: 340 }, 400, 600)).toBe(-100);
    expect(posicaoDoCalendario({ top: 100, bottom: 140 }, 400, 300)).toBe(-94);
  });
});

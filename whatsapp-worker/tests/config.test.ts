import { describe, expect, it } from "vitest";
import { lerConfiguracao } from "../src/config.js";

const base = { WORKER_SEGREDO: "um-segredo-bem-comprido", API_URL: "http://localhost:5000" };

describe("lerConfiguracao", () => {
  it("usa os padrões: só a própria máquina, porta 3110, espera de 1 a 5 s, com sandbox", () => {
    const config = lerConfiguracao(base);

    expect(config).toMatchObject({ porta: 3110, endereco: "127.0.0.1", esperaMinimaMs: 1000, esperaMaximaMs: 5000, semSandbox: false });
  });

  it("recusa começar sem segredo, ou com segredo curto", () => {
    expect(() => lerConfiguracao({ API_URL: base.API_URL })).toThrow(/WORKER_SEGREDO/);
    expect(() => lerConfiguracao({ ...base, WORKER_SEGREDO: "curto" })).toThrow(/WORKER_SEGREDO/);
  });

  it("recusa API_URL ausente ou que não seja http(s)", () => {
    expect(() => lerConfiguracao({ WORKER_SEGREDO: base.WORKER_SEGREDO })).toThrow(/API_URL/);
    expect(() => lerConfiguracao({ ...base, API_URL: "ftp://x" })).toThrow(/API_URL/);
  });

  it("recusa espera mínima maior que a máxima", () => {
    expect(() => lerConfiguracao({ ...base, ESPERA_MINIMA_MS: "6000", ESPERA_MAXIMA_MS: "5000" })).toThrow(/ESPERA_MINIMA_MS/);
  });
});

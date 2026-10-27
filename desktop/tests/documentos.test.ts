import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cepValido, cnpjValido, cpfValido, formatarCep, formatarCnpj, formatarCpf, formatarDocumento, formatarTelefone,
  mascararCep, mascararDocumento, mascararTelefone, soDigitos, telefoneValido,
} from "../src/renderer/src/lib/documentos";

// Os mesmos casos que o backend usa (docs/testes/documentos.json): os dois lados precisam concordar.
const casos = JSON.parse(readFileSync(join(__dirname, "../../docs/testes/documentos.json"), "utf8")) as {
  cpfValidos: string[]; cpfInvalidos: string[]; cnpjValidos: string[]; cnpjInvalidos: string[];
  cepValidos: string[]; cepInvalidos: string[]; telefoneValidos: string[]; telefoneInvalidos: string[];
  formatacao: Record<"cpf" | "cnpj" | "cep" | "telefone", Record<string, string>>;
};

describe("validação (casos compartilhados com o backend)", () => {
  it.each(casos.cpfValidos)("CPF válido: %s", (t) => expect(cpfValido(t)).toBe(true));
  it.each(casos.cpfInvalidos)("CPF inválido: '%s'", (t) => expect(cpfValido(t)).toBe(false));
  it.each(casos.cnpjValidos)("CNPJ válido: %s", (t) => expect(cnpjValido(t)).toBe(true));
  it.each(casos.cnpjInvalidos)("CNPJ inválido: '%s'", (t) => expect(cnpjValido(t)).toBe(false));
  it.each(casos.cepValidos)("CEP válido: %s", (t) => expect(cepValido(t)).toBe(true));
  it.each(casos.cepInvalidos)("CEP inválido: '%s'", (t) => expect(cepValido(t)).toBe(false));
  it.each(casos.telefoneValidos)("telefone válido: %s", (t) => expect(telefoneValido(t)).toBe(true));
  it.each(casos.telefoneInvalidos)("telefone inválido: '%s'", (t) => expect(telefoneValido(t)).toBe(false));
});

describe("formatação", () => {
  it("segue os mesmos exemplos do backend", () => {
    for (const [d, f] of Object.entries(casos.formatacao.cpf)) expect(formatarCpf(d)).toBe(f);
    for (const [d, f] of Object.entries(casos.formatacao.cnpj)) expect(formatarCnpj(d)).toBe(f);
    for (const [d, f] of Object.entries(casos.formatacao.cep)) expect(formatarCep(d)).toBe(f);
    for (const [d, f] of Object.entries(casos.formatacao.telefone)) expect(formatarTelefone(d)).toBe(f);
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarDocumento("123")).toBe("123");
    expect(formatarDocumento(null)).toBe("");
    expect(soDigitos("529.982.247-25")).toBe("52998224725");
  });
});

describe("máscaras de digitação", () => {
  it("documento vira CPF e depois CNPJ conforme a quantidade de dígitos", () => {
    expect(mascararDocumento("529")).toBe("529");
    expect(mascararDocumento("5299")).toBe("529.9");
    expect(mascararDocumento("5299822")).toBe("529.982.2");
    expect(mascararDocumento("52998224725")).toBe("529.982.247-25");
    expect(mascararDocumento("529.982.247-25")).toBe("529.982.247-25");
    expect(mascararDocumento("112223330001")).toBe("11.222.333/0001");
    expect(mascararDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(mascararDocumento("1122233300018199999")).toBe("11.222.333/0001-81");
    expect(mascararDocumento("abc")).toBe("");
  });

  it("telefone e CEP", () => {
    expect(mascararTelefone("")).toBe("");
    expect(mascararTelefone("4")).toBe("(4");
    expect(mascararTelefone("41999")).toBe("(41) 999");
    expect(mascararTelefone("4133334444")).toBe("(41) 3333-4444");
    expect(mascararTelefone("41999998888")).toBe("(41) 99999-8888");
    expect(mascararCep("80010")).toBe("80010");
    expect(mascararCep("80010000")).toBe("80010-000");
  });
});

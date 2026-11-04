import { describe, expect, it } from "vitest";
import { csp, navegacaoPermitida, remetenteConfiavel } from "../src/main/csp";

describe("csp", () => {
  it("em produção o renderer não faz rede e não executa script inline", () => {
    const politica = csp(false);
    expect(politica).toContain("connect-src 'none'");
    expect(politica).toContain("script-src 'self'");
    expect(politica).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(politica).toContain("object-src 'none'");
    expect(politica).toContain("base-uri 'none'");
    expect(politica).toContain("form-action 'none'");
  });

  it("origens de fora só valem para imagens (mapa e fotos de produto): nunca para script, conexão nem o resto", () => {
    for (const desenvolvimento of [false, true]) {
      const politica = csp(desenvolvimento);
      expect(politica).toMatch(/img-src 'self' data: blob: [^;]*https:/);
      // Fora do img-src, nada aceita origem externa.
      const semImagens = politica.replace(/img-src[^;]*;?/, "");
      expect(semImagens).not.toMatch(/https:/);
      // Sem curingas, a não ser a porta do servidor local de desenvolvimento.
      expect(politica.replaceAll("http://localhost:*", "")).not.toMatch(/https?:\/\/\*|\*\.|img-src[^;]*\*/);
    }
  });

  it("as prévias de foto (blob:) e o servidor local de desenvolvimento só entram no img-src", () => {
    expect(csp(false)).toContain("blob:");
    expect(csp(true)).toContain("http://localhost:*");
    expect(csp(false)).not.toContain("http://localhost");
  });
});

describe("navegação e remetente", () => {
  const arquivo = "file:///Applications/ClezarERP/resources/app/out/renderer/index.html";

  it("só permite recarregar o próprio index.html", () => {
    expect(navegacaoPermitida(arquivo, arquivo)).toBe(true);
    expect(navegacaoPermitida("file:///etc/passwd", arquivo)).toBe(false);
    expect(navegacaoPermitida("https://evil.example", arquivo)).toBe(false);
    expect(navegacaoPermitida("não é url", arquivo)).toBe(false);
  });

  it("em desenvolvimento compara a origem do servidor do Vite", () => {
    expect(navegacaoPermitida("http://localhost:5173/outra", "http://localhost:5173/")).toBe(true);
    expect(navegacaoPermitida("http://localhost:9999/", "http://localhost:5173/")).toBe(false);
  });

  it("IPC só vale se vier do app", () => {
    expect(remetenteConfiavel(arquivo, arquivo)).toBe(true);
    expect(remetenteConfiavel("https://evil.example", arquivo)).toBe(false);
    expect(remetenteConfiavel(undefined, arquivo)).toBe(false);
  });
});

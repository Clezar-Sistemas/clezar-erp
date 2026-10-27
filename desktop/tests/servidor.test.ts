import { describe, expect, it } from "vitest";
import { normalizarServidor } from "../src/main/servidor";

describe("normalizarServidor", () => {
  it("aceita https e guarda só a origem", () => {
    expect(normalizarServidor("https://minipc.tail1234.ts.net/qualquer/coisa?x=1")).toEqual({ ok: true, url: "https://minipc.tail1234.ts.net" });
  });

  it("assume https quando o protocolo é omitido", () => {
    expect(normalizarServidor("minipc.ts.net")).toEqual({ ok: true, url: "https://minipc.ts.net" });
  });

  it("aceita http apenas em localhost", () => {
    expect(normalizarServidor("http://localhost:8080")).toEqual({ ok: true, url: "http://localhost:8080" });
    expect(normalizarServidor("http://127.0.0.1:8080").ok).toBe(true);
    expect(normalizarServidor("http://192.168.0.10:8080").ok).toBe(false);
    expect(normalizarServidor("http://minipc.ts.net").ok).toBe(false);
  });

  it("recusa vazio, inválido, credenciais e outros protocolos", () => {
    expect(normalizarServidor("   ").ok).toBe(false);
    expect(normalizarServidor("https://").ok).toBe(false);
    expect(normalizarServidor("https://usuario:senha@minipc.ts.net").ok).toBe(false);
    expect(normalizarServidor("file:///etc/passwd").ok).toBe(false);
    expect(normalizarServidor("javascript:alert(1)").ok).toBe(false);
  });
});

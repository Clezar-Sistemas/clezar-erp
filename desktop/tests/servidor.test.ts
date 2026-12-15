import { describe, expect, it } from "vitest";
import { servidorDoApp } from "../src/main/servidor";

describe("servidorDoApp", () => {
  it("o app instalado aponta para a produção, a menos que o build diga outro endereço", () => {
    expect(servidorDoApp(true)).toBe("https://clezarerp.clezarhub.com.br");
    expect(servidorDoApp(true, undefined, "http://localhost:9999")).toBe("https://clezarerp.clezarhub.com.br");
    expect(servidorDoApp(true, "https://outro.exemplo.com.br")).toBe("https://outro.exemplo.com.br");
  });

  it("em desenvolvimento usa a API local ou a do ambiente, nunca a produção", () => {
    expect(servidorDoApp(false)).toBe("http://localhost:8080");
    expect(servidorDoApp(false, "https://outro.exemplo.com.br", "http://localhost:5000")).toBe("http://localhost:5000");
  });
});

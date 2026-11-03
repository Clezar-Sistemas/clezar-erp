import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RefreshTokenGuardado, type Cofre } from "../src/main/armazenamento";

function cofreDeTeste(opcoes: { recifrar?: boolean } = {}): Cofre {
  return {
    disponivel: () => true,
    cifrar: async (texto) => Buffer.from(`cifrado:${texto}`),
    decifrar: async (dados) => ({ texto: dados.toString().replace("cifrado:", ""), recifrar: opcoes.recifrar ?? false }),
  };
}

const novoArquivo = () => join(mkdtempSync(join(tmpdir(), "clezar-")), "sessao.bin");

describe("RefreshTokenGuardado", () => {
  it("grava cifrado e lê de volta", async () => {
    const guardado = new RefreshTokenGuardado(novoArquivo(), cofreDeTeste());

    await guardado.gravar("abc");

    expect(await guardado.ler()).toBe("abc");
  });

  it("gravações em sequência terminam na ordem pedida", async () => {
    const arquivo = novoArquivo();
    const guardado = new RefreshTokenGuardado(arquivo, cofreDeTeste());

    void guardado.gravar("primeiro");
    void guardado.gravar("segundo");
    await guardado.gravar(null);

    expect(readFileSync(arquivo, "utf8")).toBe("");
  });

  it("regrava quando o sistema pede para recifrar com a chave atual", async () => {
    const arquivo = novoArquivo();
    await new RefreshTokenGuardado(arquivo, cofreDeTeste()).gravar("abc");
    let cifragens = 0;
    const cofre = cofreDeTeste({ recifrar: true });
    const guardado = new RefreshTokenGuardado(arquivo, { ...cofre, cifrar: async (t) => (cifragens++, cofre.cifrar(t)) });

    expect(await guardado.ler()).toBe("abc");
    expect(cifragens).toBe(1);
  });

  it("sem cofre disponível não grava nada", async () => {
    const arquivo = novoArquivo();
    const guardado = new RefreshTokenGuardado(arquivo, { ...cofreDeTeste(), disponivel: () => false });

    await guardado.gravar("abc");

    expect(await guardado.ler()).toBeNull();
    expect(() => readFileSync(arquivo)).toThrow();
  });
});

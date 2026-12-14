import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RefreshTokenGuardado } from "../src/main/armazenamento";

const novoArquivo = () => join(mkdtempSync(join(tmpdir(), "clezar-")), "sessao.token");

describe("RefreshTokenGuardado", () => {
  it("grava e lê de volta", async () => {
    const guardado = new RefreshTokenGuardado(novoArquivo());

    await guardado.gravar("abc");

    expect(await guardado.ler()).toBe("abc");
  });

  it("apagar remove o arquivo", async () => {
    const arquivo = novoArquivo();
    const guardado = new RefreshTokenGuardado(arquivo);
    await guardado.gravar("abc");

    await guardado.gravar(null);

    expect(existsSync(arquivo)).toBe(false);
    expect(await guardado.ler()).toBeNull();
  });
});

import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { caminhoEmDocumentos } from "../src/main/pasta-de-documentos";

it("cria a pasta ClezarERP em Documentos e sugere o arquivo dentro dela", () => {
  const documentos = mkdtempSync(join(tmpdir(), "documentos-"));

  expect(caminhoEmDocumentos(documentos, "pedido.pdf")).toBe(join(documentos, "ClezarERP", "pedido.pdf"));
  expect(existsSync(join(documentos, "ClezarERP"))).toBe(true);
});

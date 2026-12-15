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

it("só o nome do arquivo conta: pasta, barra invertida e '..' do nome sugerido não saem da pasta ClezarERP", () => {
  const documentos = mkdtempSync(join(tmpdir(), "documentos-"));
  const dentro = (nome: string) => caminhoEmDocumentos(documentos, nome);

  expect(dentro("../../.ssh/config")).toBe(join(documentos, "ClezarERP", "config"));
  expect(dentro("..\\..\\Windows\\sistema.pdf")).toBe(join(documentos, "ClezarERP", "sistema.pdf"));
  expect(dentro("/etc/passwd")).toBe(join(documentos, "ClezarERP", "passwd"));
  expect(dentro("..")).toBe(join(documentos, "ClezarERP", "arquivo"));
  expect(dentro("")).toBe(join(documentos, "ClezarERP", "arquivo"));
});

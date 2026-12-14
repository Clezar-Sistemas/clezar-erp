import { mkdirSync } from "node:fs";
import { join } from "node:path";

/** Onde o app sugere salvar PDFs e planilhas: a pasta ClezarERP dentro de Documentos, criada no primeiro uso. */
export function caminhoEmDocumentos(documentos: string, nome: string): string {
  const pasta = join(documentos, "ClezarERP");
  try {
    mkdirSync(pasta, { recursive: true });
  } catch {
    return join(documentos, nome);
  }
  return join(pasta, nome);
}

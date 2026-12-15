import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";

/** Onde o app sugere salvar PDFs e planilhas: a pasta ClezarERP dentro de Documentos, criada no primeiro uso. */
export function caminhoEmDocumentos(documentos: string, nomeSugerido: string): string {
  // O nome vem da tela (ou do servidor, num download): só o nome do arquivo conta, nunca uma pasta ou "..".
  const ultimo = basename(nomeSugerido.replaceAll("\\", "/"));
  const nome = ultimo === "" || ultimo === ".." ? "arquivo" : ultimo;
  const pasta = join(documentos, "ClezarERP");
  try {
    mkdirSync(pasta, { recursive: true });
  } catch {
    return join(documentos, nome);
  }
  return join(pasta, nome);
}

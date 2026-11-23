import { clienteApi } from "@/shared/lib/api";
import type { components } from "@comum/api/schema";

export type ResultadoDaImportacao = components["schemas"]["ResultadoDaImportacaoDto"];
export type ErroDaImportacao = components["schemas"]["ErroDaImportacaoDto"];

type CorpoDeErro = { title?: string; errors?: Record<string, string[]> } | undefined;

/** O resultado de enviar a planilha: o relatório (com ou sem erros de linha), ou o motivo de o arquivo nem ter sido aceito. */
export type RespostaDaImportacao = { ok: true; resultado: ResultadoDaImportacao } | { ok: false; erro: string };

/**
 * Envia a planilha em base64. Com `apenasValidar`, o servidor confere tudo e não grava nada; sem ele, grava se não houver nenhum erro.
 * O 400 (arquivo ilegível, cabeçalho errado, linhas demais) traz o motivo; erro de linha vem no relatório.
 */
export async function enviarPlanilha(nomeDoArquivo: string, dadosBase64: string, apenasValidar: boolean): Promise<RespostaDaImportacao> {
  const { data, error } = await clienteApi().POST("/api/produtos/importacao", { body: { nomeDoArquivo, dadosBase64, apenasValidar } });
  if (data) return { ok: true, resultado: data };
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? "Não foi possível enviar a planilha." };
}

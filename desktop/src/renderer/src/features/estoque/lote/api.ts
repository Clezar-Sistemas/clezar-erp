import { clienteApi } from "@/shared/lib/api";
import type { components } from "@comum/api/schema";

export type ResultadoDaImportacao = components["schemas"]["ResultadoDaImportacaoDto"];
export type Problema = components["schemas"]["ErroDaImportacaoDto"];
export type CadastroNovo = components["schemas"]["CadastroNovoDto"];
export type LinhaDaImportacao = components["schemas"]["LinhaDeImportacaoDto"];
export type OpcoesDaImportacao = components["schemas"]["OpcoesDaImportacaoDto"];
export type ColunaDaImportacao = components["schemas"]["ColunaDaImportacaoDto"];

type CorpoDeErro = { title?: string; errors?: Record<string, string[]> } | undefined;

export type Resposta<T> = { ok: true; valor: T } | { ok: false; erro: string };

function responder<T>(data: T | undefined, error: unknown, padrao: string): Resposta<T> {
  if (data) return { ok: true, valor: data };
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? padrao };
}

/** Lê o arquivo no servidor: devolve as linhas como estão, sem julgar os valores. O 400 (arquivo ilegível, cabeçalho) traz o motivo. */
export async function lerPlanilha(nomeDoArquivo: string, dadosBase64: string): Promise<Resposta<LinhaDaImportacao[]>> {
  const { data, error } = await clienteApi().POST("/api/estoque/produtos/importacao/leitura", { body: { nomeDoArquivo, dadosBase64 } });
  return responder(data?.linhas, error, "Não foi possível ler a planilha.");
}

/** Com `apenasValidar`, o servidor confere tudo e não grava nada; sem ele, grava se não houver nenhum erro. */
export async function enviarLinhas(linhas: LinhaDaImportacao[], apenasValidar: boolean, criarCadastros: boolean): Promise<Resposta<ResultadoDaImportacao>> {
  const { data, error } = await clienteApi().POST("/api/estoque/produtos/importacao", { body: { linhas, apenasValidar, criarCadastros } });
  return responder(data, error, "Não foi possível conferir os produtos.");
}

export async function carregarOpcoes(): Promise<Resposta<OpcoesDaImportacao>> {
  const { data, error } = await clienteApi().GET("/api/estoque/produtos/importacao/opcoes");
  return responder(data, error, "Não foi possível carregar os cadastros.");
}

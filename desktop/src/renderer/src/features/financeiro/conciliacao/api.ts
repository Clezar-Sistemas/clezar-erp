import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type TransacaoBancaria = components["schemas"]["TransacaoBancariaDto"];
export type StatusDaTransacao = components["schemas"]["StatusDaTransacao"];
export type ExtratoImportado = components["schemas"]["ExtratoImportadoDto"];
export type SugestaoDeConciliacao = components["schemas"]["SugestaoDeConciliacaoDto"];
export type CandidatoDeConciliacao = components["schemas"]["CandidatoDeConciliacaoDto"];
export type BaixaExistente = components["schemas"]["BaixaExistenteDto"];
export type ResultadoDaConciliacao = components["schemas"]["ResultadoDaConciliacaoDto"];

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;
type Recusa = Extract<ResultadoDoSalvar, { ok: false }>;
export type Resultado<T> = { ok: true; registro: T } | Recusa;

/** A recusa de uma regra (409) vem com o motivo no título; nos outros erros vale o tratamento padrão dos formulários. */
function recusa(status: number, corpo: CorpoDeErro): Recusa {
  if (status === 409 && corpo?.title && !corpo.errors) return { ok: false, erro: corpo.title };
  return paraResultadoDoSalvar(status, corpo) as Recusa;
}

const chaveDeIdempotencia = () => ({ "Idempotency-Key": crypto.randomUUID() });

export const carregarTransacoes = carregarDoServidor<TransacaoBancaria>((query) => clienteApi().GET("/api/financeiro/conciliacao/transacoes", { params: { query } }));

/** Os bytes do arquivo em base64: o servidor lê a codificação do texto no cabeçalho do OFX (os bancos antigos mandam Latin-1). */
async function paraBase64(arquivo: File): Promise<string> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

/** Importa o extrato OFX numa conta. Devolve quantos lançamentos eram novos e quantos o sistema já conhecia. */
export async function importarExtrato(contaBancariaId: string, arquivo: File): Promise<Resultado<ExtratoImportado>> {
  const conteudoBase64 = await paraBase64(arquivo);
  const { data, error, response } = await clienteApi().POST("/api/financeiro/conciliacao/extratos", { body: { contaBancariaId, nomeDoArquivo: arquivo.name, conteudoBase64 }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function carregarSugestoes(id: string): Promise<SugestaoDeConciliacao[] | null> {
  const { data } = await clienteApi().GET("/api/financeiro/conciliacao/transacoes/{id}/sugestoes", { params: { path: { id } } });
  return data ?? null;
}

export async function carregarCandidatos(id: string): Promise<CandidatoDeConciliacao[] | null> {
  const { data } = await clienteApi().GET("/api/financeiro/conciliacao/transacoes/{id}/candidatos", { params: { path: { id } } });
  return data ?? null;
}

export async function carregarBaixasExistentes(id: string): Promise<BaixaExistente[] | null> {
  const { data } = await clienteApi().GET("/api/financeiro/conciliacao/transacoes/{id}/baixas-existentes", { params: { path: { id } } });
  return data ?? null;
}

/** Liga o lançamento a baixas que já existem, sem lançar nada: a soma delas tem de bater com o valor do banco. */
export async function vincularBaixas(id: string, baixaIds: string[]): Promise<Resultado<ResultadoDaConciliacao>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/conciliacao/transacoes/{id}/vincular", { params: { path: { id } }, body: { baixaIds }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** Desfaz a conciliação: estorna as baixas que ela lançou, solta as que já existiam e volta o lançamento a pendente. */
export async function desfazerConciliacao(id: string, motivo: string | null): Promise<Resultado<TransacaoBancaria>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/conciliacao/transacoes/{id}/desfazer", { params: { path: { id } }, body: { motivo } });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function conciliar(id: string, tituloIds: string[]): Promise<Resultado<ResultadoDaConciliacao>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/conciliacao/transacoes/{id}/conciliar", { params: { path: { id } }, body: { tituloIds }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function ignorarTransacao(id: string, motivo: string | null): Promise<Resultado<TransacaoBancaria>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/conciliacao/transacoes/{id}/ignorar", { params: { path: { id } }, body: { motivo } });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function reabrirTransacao(id: string): Promise<Resultado<TransacaoBancaria>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/conciliacao/transacoes/{id}/reabrir", { params: { path: { id } } });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

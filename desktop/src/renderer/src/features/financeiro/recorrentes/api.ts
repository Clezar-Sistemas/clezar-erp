import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type ContaRecorrenteCompleta = components["schemas"]["ContaRecorrenteDto"];
export type ContaRecorrenteResumo = components["schemas"]["ContaRecorrenteResumoDto"];
export type PedidoDeContaRecorrente = components["schemas"]["ContaRecorrenteRequest"];
export type GeracaoDeRecorrentes = components["schemas"]["GeracaoDeRecorrentesDto"];
export type ResultadoDeContaRecorrente = ResultadoDoSalvar & { registro?: ContaRecorrenteCompleta };

export const carregarContasRecorrentes = carregarDoServidor<ContaRecorrenteResumo>((query) => clienteApi().GET("/api/financeiro/contas-recorrentes", { params: { query } }));

export async function obterContaRecorrente(id: string) {
  const { data, response } = await clienteApi().GET("/api/financeiro/contas-recorrentes/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarContaRecorrente(pedido: PedidoDeContaRecorrente): Promise<ResultadoDeContaRecorrente> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/contas-recorrentes", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarContaRecorrente(id: string, pedido: PedidoDeContaRecorrente): Promise<ResultadoDeContaRecorrente> {
  const { data, error, response } = await clienteApi().PUT("/api/financeiro/contas-recorrentes/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDeContaRecorrente(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/financeiro/contas-recorrentes/{id}/reativar" : "/api/financeiro/contas-recorrentes/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

/** Gera as contas a pagar dos meses que ainda não saíram, até o mês `ate` (aaaa-mm-dd; vale o mês). */
export async function gerarContasRecorrentes(ate: string): Promise<{ ok: true; geracao: GeracaoDeRecorrentes } | { ok: false; erro: string }> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/contas-recorrentes/gerar", { params: { query: { ate } }, headers: { "Idempotency-Key": crypto.randomUUID() } });
  if (data) return { ok: true, geracao: data };
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? `Não foi possível gerar as contas (${response.status}).` };
}

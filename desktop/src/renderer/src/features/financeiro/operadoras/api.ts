import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type OperadoraCompleta = components["schemas"]["OperadoraDto"];
export type OperadoraResumo = components["schemas"]["OperadoraResumoDto"];
export type PedidoDeOperadora = components["schemas"]["OperadoraRequest"];
export type ResultadoDaOperadora = ResultadoDoSalvar & { registro?: OperadoraCompleta };

export const carregarOperadoras = carregarDoServidor<OperadoraResumo>((query) => clienteApi().GET("/api/financeiro/operadoras", { params: { query } }));

export async function obterOperadora(id: string) {
  const { data, response } = await clienteApi().GET("/api/financeiro/operadoras/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarOperadora(pedido: PedidoDeOperadora): Promise<ResultadoDaOperadora> {
  // A chave de idempotência evita operadora duplicada se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/financeiro/operadoras", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarOperadora(id: string, pedido: PedidoDeOperadora): Promise<ResultadoDaOperadora> {
  const { data, error, response } = await clienteApi().PUT("/api/financeiro/operadoras/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDaOperadora(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/financeiro/operadoras/{id}/reativar" : "/api/financeiro/operadoras/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

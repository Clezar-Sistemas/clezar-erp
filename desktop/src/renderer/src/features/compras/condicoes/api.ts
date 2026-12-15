import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type CondicaoDePagamentoCompleto = components["schemas"]["CondicaoDePagamentoDto"];
export type CondicaoDePagamentoResumo = components["schemas"]["CondicaoDePagamentoResumoDto"];
export type PedidoDeCondicaoDePagamento = components["schemas"]["CondicaoDePagamentoRequest"];
export type ResultadoDeCondicaoDePagamento = ResultadoDoSalvar & { registro?: CondicaoDePagamentoCompleto };

export const carregarCondicoesDePagamento = carregarDoServidor<CondicaoDePagamentoResumo>((query) => clienteApi().GET("/api/compras/condicoes-de-pagamento", { params: { query } }));

export async function obterCondicaoDePagamento(id: string) {
  const { data, response } = await clienteApi().GET("/api/compras/condicoes-de-pagamento/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarCondicaoDePagamento(pedido: PedidoDeCondicaoDePagamento): Promise<ResultadoDeCondicaoDePagamento> {
  // A chave de idempotência evita registro duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/compras/condicoes-de-pagamento", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarCondicaoDePagamento(id: string, pedido: PedidoDeCondicaoDePagamento): Promise<ResultadoDeCondicaoDePagamento> {
  const { data, error, response } = await clienteApi().PUT("/api/compras/condicoes-de-pagamento/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDeCondicaoDePagamento(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/compras/condicoes-de-pagamento/{id}/reativar" : "/api/compras/condicoes-de-pagamento/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

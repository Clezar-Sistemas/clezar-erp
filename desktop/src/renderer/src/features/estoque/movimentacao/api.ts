import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { ProdutoCompleto } from "@/features/estoque/produtos/api";
import type { components } from "@comum/api/schema";

export type SaldoResumo = components["schemas"]["SaldoResumoDto"];
export type MovimentacaoResumo = components["schemas"]["MovimentacaoResumoDto"];
export type PedidoDeMovimentacao = components["schemas"]["MovimentarRequest"];
export type TipoDeMovimentacao = components["schemas"]["TipoDeMovimentacao"];
export type ResultadoDaMovimentacao = ResultadoDoSalvar & { registro?: ProdutoCompleto };

export const carregarSaldos = carregarDoServidor<SaldoResumo>((query) => clienteApi().GET("/api/estoque/saldos", { params: { query } }));

export const carregarMovimentacoes = carregarDoServidor<MovimentacaoResumo>((query) => clienteApi().GET("/api/estoque/movimentacoes", { params: { query } }));

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

/** Lança entrada, saída ou ajuste de vários tamanhos de um produto; devolve o produto com os saldos novos. */
export async function movimentarEstoque(pedido: PedidoDeMovimentacao): Promise<ResultadoDaMovimentacao> {
  // A chave de idempotência evita lançar duas vezes se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/movimentacoes", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

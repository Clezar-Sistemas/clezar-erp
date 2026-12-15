import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type CategoriaFinanceiraCompleto = components["schemas"]["CategoriaFinanceiraDto"];
export type CategoriaFinanceiraResumo = components["schemas"]["CategoriaFinanceiraResumoDto"];
export type PedidoDeCategoriaFinanceira = components["schemas"]["CategoriaFinanceiraRequest"];
export type ResultadoDeCategoriaFinanceira = ResultadoDoSalvar & { registro?: CategoriaFinanceiraCompleto };

export const carregarCategoriasFinanceiras = carregarDoServidor<CategoriaFinanceiraResumo>((query) => clienteApi().GET("/api/financeiro/categorias-financeiras", { params: { query } }));

/** Todas as categorias financeiras da empresa, na ordem da árvore, sem paginar: alimenta os seletores. */
export async function obterArvoreDeCategoriasFinanceiras(): Promise<CategoriaFinanceiraResumo[]> {
  const { data } = await clienteApi().GET("/api/financeiro/categorias-financeiras/arvore");
  if (!data) throw new Error("Não foi possível carregar as categorias.");
  return data;
}

export async function obterCategoriaFinanceira(id: string) {
  const { data, response } = await clienteApi().GET("/api/financeiro/categorias-financeiras/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarCategoriaFinanceira(pedido: PedidoDeCategoriaFinanceira): Promise<ResultadoDeCategoriaFinanceira> {
  // A chave de idempotência evita categoria duplicada se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/financeiro/categorias-financeiras", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarCategoriaFinanceira(id: string, pedido: PedidoDeCategoriaFinanceira): Promise<ResultadoDeCategoriaFinanceira> {
  const { data, error, response } = await clienteApi().PUT("/api/financeiro/categorias-financeiras/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDeCategoriaFinanceira(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/financeiro/categorias-financeiras/{id}/reativar" : "/api/financeiro/categorias-financeiras/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

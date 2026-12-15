import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type CategoriaCompleta = components["schemas"]["CategoriaDto"];
export type CategoriaResumo = components["schemas"]["CategoriaResumoDto"];
export type PedidoDeCategoria = components["schemas"]["CategoriaRequest"];
export type ResultadoDaCategoria = ResultadoDoSalvar & { registro?: CategoriaCompleta };

export const carregarCategorias = carregarDoServidor<CategoriaResumo>((query) => clienteApi().GET("/api/estoque/categorias", { params: { query } }));

/** Todas as categorias da empresa, na ordem da árvore, sem paginar: alimenta o seletor de categoria. */
export async function obterArvoreDeCategorias(): Promise<CategoriaResumo[]> {
  const { data } = await clienteApi().GET("/api/estoque/categorias/arvore");
  if (!data) throw new Error("Não foi possível carregar as categorias.");
  return data;
}

export async function obterCategoria(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/categorias/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarCategoria(pedido: PedidoDeCategoria): Promise<ResultadoDaCategoria> {
  // A chave de idempotência evita categoria duplicada se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/categorias", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarCategoria(id: string, pedido: PedidoDeCategoria): Promise<ResultadoDaCategoria> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/categorias/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDaCategoria(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/categorias/{id}/reativar" : "/api/estoque/categorias/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

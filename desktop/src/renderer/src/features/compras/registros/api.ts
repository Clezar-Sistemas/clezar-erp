import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor, paraConsulta } from "@/shared/grid/servidor";
import type { ParamsGrid } from "@/shared/grid/logica";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type StatusDaCompra = components["schemas"]["StatusDaCompra"];
export type CompraResumo = components["schemas"]["CompraResumoDto"];
export type Compra = components["schemas"]["CompraDto"];
export type PedidoDeCompra = components["schemas"]["CompraRequest"];
export type ItemDoPedido = components["schemas"]["ItemDeCompraRequest"];
export type ItemDeCompra = components["schemas"]["ItemDeCompraDto"];
export type ParcelaDaCompra = components["schemas"]["ParcelaDaCompraDto"];
export type ComprasPorFornecedor = components["schemas"]["ComprasPorFornecedorDto"];
export type TotaisDeCompras = components["schemas"]["TotaisDeComprasDto"];
export type ResumoDoFornecedor = components["schemas"]["ResumoDoFornecedorDto"];

/** O resultado de uma chamada que muda uma compra: o que o servidor devolveu, ou o motivo da recusa. */
export type ResultadoDeCompra = { ok: true; registro: Compra } | Extract<ResultadoDoSalvar, { ok: false }>;

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

/** A recusa de uma regra (409) vem com o motivo no título: é ele que a pessoa precisa ler. Nos outros erros vale o tratamento padrão. */
function recusa(status: number, corpo: CorpoDeErro): Extract<ResultadoDoSalvar, { ok: false }> {
  if (status === 409 && corpo?.title && !corpo.errors) return { ok: false, erro: corpo.title };
  return paraResultadoDoSalvar(status, corpo) as Extract<ResultadoDoSalvar, { ok: false }>;
}

export const carregarCompras = carregarDoServidor<CompraResumo>((query) => clienteApi().GET("/api/compras", { params: { query } }));

/** Os totais do que a lista mostra (comprado e cancelado), com a mesma busca e os mesmos filtros dela. Nulo se falhou. */
export async function carregarTotaisDeCompras(params: ParamsGrid, sinal?: AbortSignal): Promise<TotaisDeCompras | null> {
  const { pagina: _pagina, tamanho: _tamanho, ordenar: _ordenar, ...consulta } = paraConsulta(params);
  const { data } = await clienteApi().GET("/api/compras/totais", { params: { query: consulta }, signal: sinal });
  return data ?? null;
}

export async function obterCompra(id: string): Promise<{ registro?: Compra; status: number }> {
  const { data, response } = await clienteApi().GET("/api/compras/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

/** Registra a compra e gera as contas a pagar dela, na mesma gravação. */
export async function registrarCompra(pedido: PedidoDeCompra): Promise<ResultadoDeCompra> {
  // A chave de idempotência evita compra duplicada se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/compras", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function cancelarCompra(id: string, motivo: string): Promise<ResultadoDeCompra> {
  const { data, error, response } = await clienteApi().POST("/api/compras/{id}/cancelar", {
    params: { path: { id } },
    body: { motivo, data: null },
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function carregarComprasPorFornecedor(de: string, ate: string): Promise<{ ok: true; dados: ComprasPorFornecedor } | { ok: false; erro: string }> {
  const { data, error } = await clienteApi().GET("/api/compras/por-fornecedor", { params: { query: { de, ate } } });
  if (data) return { ok: true, dados: data };
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? "Não foi possível carregar as compras por fornecedor." };
}

/** Quem pode estar numa compra: só o que os seletores precisam. */
export interface OpcaoDeCadastro {
  id: string;
  nome: string;
  ativo: boolean;
}

// Os seletores do formulário leem as listas direto da API: a compra não importa de outras features (Pessoas, Financeiro).
export const carregarFornecedoresParaCompra = carregarDoServidor<OpcaoDeCadastro>((query) => clienteApi().GET("/api/compras/fornecedores", { params: { query } }));
export const carregarContasParaCompra = carregarDoServidor<OpcaoDeCadastro>((query) => clienteApi().GET("/api/compras/contas-bancarias", { params: { query } }));
export const carregarMeiosParaCompra = carregarDoServidor<OpcaoDeCadastro>((query) => clienteApi().GET("/api/compras/meios-de-pagamento", { params: { query } }));

/** As categorias de despesa ativas, com o caminho na árvore. Falha se o servidor não responde. */
export async function carregarCategoriasDeDespesa(): Promise<{ valor: string; rotulo: string }[]> {
  const { data } = await clienteApi().GET("/api/compras/categorias-financeiras/arvore");
  if (!data) throw new Error("Não foi possível carregar as categorias.");
  return data.filter((c) => c.natureza === "Despesa" && c.ativo).map((c) => ({ valor: c.id, rotulo: c.caminho }));
}

/** O quanto já se comprou do fornecedor. Nulo se não foi possível carregar (a seção só não aparece). */
export async function carregarResumoDoFornecedor(fornecedorId: string): Promise<ResumoDoFornecedor | null> {
  const { data } = await clienteApi().GET("/api/compras/fornecedor/{fornecedorId}/resumo", { params: { path: { fornecedorId } } });
  return data ?? null;
}

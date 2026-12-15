import { comSaldoLivre } from "@/shared/pdv/saldo";
import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor, paraConsulta } from "@/shared/grid/servidor";
import type { ParamsGrid } from "@/shared/grid/logica";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import type { components } from "@comum/api/schema";
import { prontasDeOutrosClientes } from "./valores";

export type StatusDaEncomenda = components["schemas"]["StatusDaEncomenda"];
export type SituacaoDoPrazo = components["schemas"]["SituacaoDoPrazo"];
export type EncomendaResumo = components["schemas"]["EncomendaResumoDto"];
export type Encomenda = components["schemas"]["EncomendaDto"];
export type ItemDaEncomenda = components["schemas"]["ItemDeEncomendaDto"];
export type PedidoDeEncomenda = components["schemas"]["EncomendaRequest"];
export type PedidoDeEntrega = components["schemas"]["EntregaRequest"];
export type ResultadoDaEntrega = components["schemas"]["ResultadoDaEntregaDto"];
export type TotaisDeEncomendas = components["schemas"]["TotaisDeEncomendasDto"];
export type MeioDePagamentoResumo = components["schemas"]["MeioDePagamentoResumoDto"];
export type ConfiguracaoDeVendas = components["schemas"]["ConfiguracaoDeVendasDto"];

/** O resultado de uma chamada que muda uma encomenda: o que o servidor devolveu, ou o motivo da recusa. */
export type ResultadoDaEncomenda<T> = { ok: true; registro: T } | Extract<ResultadoDoSalvar, { ok: false }>;

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

/** A recusa de uma regra (409) vem com o motivo no título: é ele que a pessoa precisa ler. Nos outros erros vale o tratamento padrão. */
function recusa(status: number, corpo: CorpoDeErro): Extract<ResultadoDoSalvar, { ok: false }> {
  if (status === 409 && corpo?.title && !corpo.errors) return { ok: false, erro: corpo.title };
  return paraResultadoDoSalvar(status, corpo) as Extract<ResultadoDoSalvar, { ok: false }>;
}

const chaveDeIdempotencia = () => ({ "Idempotency-Key": crypto.randomUUID() });

export const carregarEncomendas = carregarDoServidor<EncomendaResumo>((query) => clienteApi().GET("/api/encomendas", { params: { query } }));

export async function obterEncomenda(id: string): Promise<{ registro?: Encomenda; status: number }> {
  const { data, response } = await clienteApi().GET("/api/encomendas/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export async function registrarEncomenda(pedido: PedidoDeEncomenda): Promise<ResultadoDaEncomenda<Encomenda>> {
  const { data, error, response } = await clienteApi().POST("/api/encomendas", { body: pedido, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export type PedidoDeEdicao = components["schemas"]["EdicaoDeEncomendaRequest"];

export async function editarEncomenda(id: string, pedido: PedidoDeEdicao): Promise<ResultadoDaEncomenda<Encomenda>> {
  const { data, error, response } = await clienteApi().PUT("/api/encomendas/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export const carregarClientesParaEdicao = carregarDoServidor<{ id: string; nome: string; ativo: boolean }>((query) => clienteApi().GET("/api/encomendas/clientes", { params: { query } }));

export async function iniciarProducao(id: string): Promise<ResultadoDaEncomenda<Encomenda>> {
  const { data, error, response } = await clienteApi().POST("/api/encomendas/{id}/iniciar-producao", { params: { path: { id } }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function desfazerProducao(id: string): Promise<ResultadoDaEncomenda<Encomenda>> {
  const { data, error, response } = await clienteApi().POST("/api/encomendas/{id}/desfazer-producao", { params: { path: { id } }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function registrarProducao(id: string, itens: { itemDeEncomendaId: string; quantidade: number }[]): Promise<ResultadoDaEncomenda<Encomenda>> {
  const { data, error, response } = await clienteApi().POST("/api/encomendas/{id}/producao", { params: { path: { id } }, body: { itens }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function entregarEncomendas(pedido: PedidoDeEntrega): Promise<ResultadoDaEncomenda<ResultadoDaEntrega>> {
  const { data, error, response } = await clienteApi().POST("/api/encomendas/entregas", { body: pedido, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function cancelarEncomenda(id: string, motivo: string, gerarEstoque: boolean): Promise<ResultadoDaEncomenda<Encomenda>> {
  const { data, error, response } = await clienteApi().POST("/api/encomendas/{id}/cancelar", { params: { path: { id } }, body: { motivo, data: null, gerarEstoque }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** Os totais do que a lista mostra, com a mesma busca e os mesmos filtros dela. Nulo se falhou. */
export async function carregarTotaisDeEncomendas(params: ParamsGrid, sinal?: AbortSignal): Promise<TotaisDeEncomendas | null> {
  const { pagina: _pagina, tamanho: _tamanho, ordenar: _ordenar, ...consulta } = paraConsulta(params);
  const { data } = await clienteApi().GET("/api/encomendas/totais", { params: { query: consulta }, signal: sinal });
  return data ?? null;
}

/** As outras encomendas em andamento do mesmo cliente, completas (itens e recebíveis): a entrega pode consolidá-las. */
export async function carregarOutrasDoCliente(clienteId: string, exceto: string): Promise<Encomenda[]> {
  const { data } = await clienteApi().GET("/api/encomendas", { params: { query: { filtro: [`clienteId:${clienteId}`], tamanho: 50, ordenar: "previsao" } } });
  const ids = (data?.itens ?? []).filter((e) => e.id !== exceto && (e.status === "Aberta" || e.status === "EmProducao" || e.status === "Pronta")).map((e) => e.id);
  const completas = await Promise.all(ids.map((id) => obterEncomenda(id)));
  return completas.flatMap((c) => (c.registro ? [c.registro] : []));
}

/** As encomendas de outros clientes que já têm peça pronta para entregar (a lista de "levar também"). Vazia se não deu para carregar. */
export async function carregarProntasDeOutrosClientes(clienteId: string, exceto: string): Promise<EncomendaResumo[]> {
  const listas = await Promise.all(
    (["Aberta", "EmProducao", "Pronta"] as const).map((status) => clienteApi().GET("/api/encomendas", { params: { query: { filtro: [`status:${status}`], tamanho: 50, ordenar: "previsao" } } })),
  );
  return prontasDeOutrosClientes(listas.flatMap((l) => l.data?.itens ?? []), clienteId, exceto);
}

export const carregarMeiosParaEncomenda = carregarDoServidor<MeioDePagamentoResumo>((query) => clienteApi().GET("/api/encomendas/meios-de-pagamento", { params: { query } }));

/** Os produtos com preços e saldo por tamanho (a busca do PDV). Lança se o servidor não responde. */
export async function buscarProdutosParaEncomenda(busca: string, sinal?: AbortSignal): Promise<ProdutoParaPdv[]> {
  const { data } = await clienteApi().GET("/api/vendas/produtos", { params: { query: { busca: busca.trim() || undefined } }, signal: sinal });
  if (!data) throw new Error("Não foi possível buscar os produtos.");
  return comSaldoLivre(data);
}

export async function obterConfiguracaoParaEncomenda(): Promise<ConfiguracaoDeVendas | null> {
  const { data } = await clienteApi().GET("/api/vendas/configuracao");
  return data ?? null;
}

/** Os tamanhos das grades, sem repetir: as sugestões da peça fora do cadastro. Sem eles, o tamanho ainda se digita. */
export async function obterTamanhosDasGrades(): Promise<string[]> {
  const { data } = await clienteApi().GET("/api/estoque/grades", { params: { query: { tamanho: 100 } } });
  return [...new Set((data?.itens ?? []).filter((g) => g.ativo).flatMap((g) => g.tamanhos))];
}

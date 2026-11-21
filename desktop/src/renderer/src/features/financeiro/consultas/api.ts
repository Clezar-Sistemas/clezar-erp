import { clienteApi } from "@/shared/lib/api";
import type { components } from "@comum/api/schema";

export type FluxoDeCaixa = components["schemas"]["FluxoDeCaixaDto"];
export type DiaDoFluxo = components["schemas"]["DiaDoFluxoDto"];
export type ResultadoPorCategoria = components["schemas"]["ResultadoPorCategoriaDto"];
export type LinhaDoResultado = components["schemas"]["LinhaDoResultadoDto"];
export type AgendaDoCartao = components["schemas"]["AgendaDoCartaoDto"];
export type DiaDaAgendaDoCartao = components["schemas"]["DiaDaAgendaDoCartaoDto"];

/** O que a consulta devolve: os dados, ou o motivo (a recusa do servidor, como "A data final não pode ser antes da inicial"). */
export type ResultadoDaConsulta<T> = { ok: true; dados: T } | { ok: false; erro: string };

type CorpoDeErro = { title?: string; errors?: Record<string, string[]> } | undefined;

function falha(error: unknown, padrao: string): { ok: false; erro: string } {
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? padrao };
}

export async function carregarFluxoDeCaixa(de: string, ate: string): Promise<ResultadoDaConsulta<FluxoDeCaixa>> {
  const { data, error } = await clienteApi().GET("/api/financeiro/fluxo-de-caixa", { params: { query: { de, ate } } });
  return data ? { ok: true, dados: data } : falha(error, "Não foi possível carregar o fluxo de caixa.");
}

export async function carregarResultadoPorCategoria(de: string, ate: string): Promise<ResultadoDaConsulta<ResultadoPorCategoria>> {
  const { data, error } = await clienteApi().GET("/api/financeiro/resultado-por-categoria", { params: { query: { de, ate } } });
  return data ? { ok: true, dados: data } : falha(error, "Não foi possível carregar o resultado.");
}

export async function carregarAgendaDoCartao(de: string, ate: string): Promise<ResultadoDaConsulta<AgendaDoCartao>> {
  const { data, error } = await clienteApi().GET("/api/financeiro/agenda-do-cartao", { params: { query: { de, ate } } });
  return data ? { ok: true, dados: data } : falha(error, "Não foi possível carregar a agenda do cartão.");
}

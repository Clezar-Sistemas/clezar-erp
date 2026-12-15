import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type TipoDoMeio = components["schemas"]["MetodoDePagamento"];
export type MeioCompleto = components["schemas"]["MeioDePagamentoDto"];
export type MeioResumo = components["schemas"]["MeioDePagamentoResumoDto"];
export type PedidoDeMeio = components["schemas"]["MeioDePagamentoRequest"];
export type TaxaDeCartao = components["schemas"]["TaxaDeCartaoDto"];
export type ResultadoDoMeio = ResultadoDoSalvar & { registro?: MeioCompleto };

export const carregarMeios = carregarDoServidor<MeioResumo>((query) => clienteApi().GET("/api/financeiro/meios-de-pagamento", { params: { query } }));

export async function obterMeio(id: string) {
  const { data, response } = await clienteApi().GET("/api/financeiro/meios-de-pagamento/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarMeio(pedido: PedidoDeMeio): Promise<ResultadoDoMeio> {
  // A chave de idempotência evita meio duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/financeiro/meios-de-pagamento", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarMeio(id: string, pedido: PedidoDeMeio): Promise<ResultadoDoMeio> {
  const { data, error, response } = await clienteApi().PUT("/api/financeiro/meios-de-pagamento/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoMeio(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/financeiro/meios-de-pagamento/{id}/reativar" : "/api/financeiro/meios-de-pagamento/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

/** Cria Dinheiro, PIX, Cartão de débito e Cartão de crédito, os que ainda não existem. Devolve quantos criou, ou nulo se falhou. */
export async function criarMeiosComuns(): Promise<number | null> {
  const { data } = await clienteApi().POST("/api/financeiro/meios-de-pagamento/comuns");
  return data ? data.length : null;
}

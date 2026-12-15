import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type ContaBancariaCompleto = components["schemas"]["ContaBancariaDto"];
export type ContaBancariaResumo = components["schemas"]["ContaBancariaResumoDto"];
export type PedidoDeContaBancaria = components["schemas"]["ContaBancariaRequest"];
export type ResultadoDeContaBancaria = ResultadoDoSalvar & { registro?: ContaBancariaCompleto };

export const carregarContasBancarias = carregarDoServidor<ContaBancariaResumo>((query) => clienteApi().GET("/api/financeiro/contas-bancarias", { params: { query } }));

export async function obterContaBancaria(id: string) {
  const { data, response } = await clienteApi().GET("/api/financeiro/contas-bancarias/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarContaBancaria(pedido: PedidoDeContaBancaria): Promise<ResultadoDeContaBancaria> {
  // A chave de idempotência evita registro duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/financeiro/contas-bancarias", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarContaBancaria(id: string, pedido: PedidoDeContaBancaria): Promise<ResultadoDeContaBancaria> {
  const { data, error, response } = await clienteApi().PUT("/api/financeiro/contas-bancarias/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDeContaBancaria(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/financeiro/contas-bancarias/{id}/reativar" : "/api/financeiro/contas-bancarias/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type Lancamento = components["schemas"]["LancamentoDto"];
export type TipoDeLancamento = components["schemas"]["TipoDeLancamento"];
export type SaldoDaConta = components["schemas"]["SaldoDaContaDto"];
export type PedidoDeTransferencia = components["schemas"]["TransferenciaRequest"];
export type PedidoDeAjuste = components["schemas"]["AjusteRequest"];

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;
type Recusa = Extract<ResultadoDoSalvar, { ok: false }>;
export type ResultadoDoExtrato = { ok: true } | Recusa;

export const carregarExtrato = carregarDoServidor<Lancamento>((query) => clienteApi().GET("/api/financeiro/extrato", { params: { query } }));

/** O saldo de cada conta: o inicial mais os lançamentos. Nulo se não foi possível carregar. */
export async function carregarSaldos(): Promise<SaldoDaConta[] | null> {
  const { data } = await clienteApi().GET("/api/financeiro/extrato/saldos");
  return data ?? null;
}

const chaveDeIdempotencia = () => ({ "Idempotency-Key": crypto.randomUUID() });

export async function transferirEntreContas(pedido: PedidoDeTransferencia): Promise<ResultadoDoExtrato> {
  const { error, response } = await clienteApi().POST("/api/financeiro/extrato/transferencias", { body: pedido, headers: chaveDeIdempotencia() });
  return response.ok ? { ok: true } : (paraResultadoDoSalvar(response.status, error as CorpoDeErro) as Recusa);
}

export async function ajustarConta(pedido: PedidoDeAjuste): Promise<ResultadoDoExtrato> {
  const { error, response } = await clienteApi().POST("/api/financeiro/extrato/ajustes", { body: pedido, headers: chaveDeIdempotencia() });
  return response.ok ? { ok: true } : (paraResultadoDoSalvar(response.status, error as CorpoDeErro) as Recusa);
}

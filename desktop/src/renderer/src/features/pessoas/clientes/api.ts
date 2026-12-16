import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { PedidoDePessoa, PessoaCompleta, PessoaResumo } from "@/features/pessoas/cadastro";

export type ClienteResumo = PessoaResumo;
export type ClienteCompleto = PessoaCompleta;
export type PedidoDeCliente = PedidoDePessoa;

export const carregarClientes = carregarDoServidor<ClienteResumo>((query) => clienteApi().GET("/api/vendas/clientes", { params: { query } }));

export async function obterCliente(id: string): Promise<{ cliente?: ClienteCompleto; status: number }> {
  const { data, response } = await clienteApi().GET("/api/vendas/clientes/{id}", { params: { path: { id } } });
  return { cliente: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarCliente(pedido: PedidoDeCliente): Promise<ResultadoDoSalvar & { cliente?: ClienteCompleto }> {
  // A chave de idempotência evita cliente duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/vendas/clientes", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, cliente: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarCliente(id: string, pedido: PedidoDeCliente): Promise<ResultadoDoSalvar & { cliente?: ClienteCompleto }> {
  const { data, error, response } = await clienteApi().PUT("/api/vendas/clientes/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, cliente: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacao(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/vendas/clientes/{id}/reativar" : "/api/vendas/clientes/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { PedidoDePessoa, PessoaResumo, ResultadoPessoa } from "@/features/pessoas/cadastro";

export const carregarRevendedores = carregarDoServidor<PessoaResumo>((query) => clienteApi().GET("/api/fichas/revendedores", { params: { query } }));

export async function obterRevendedor(id: string) {
  const { data, response } = await clienteApi().GET("/api/fichas/revendedores/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarRevendedor(pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  // A chave de idempotência evita revendedor duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/fichas/revendedores", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarRevendedor(id: string, pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  const { data, error, response } = await clienteApi().PUT("/api/fichas/revendedores/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoRevendedor(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/fichas/revendedores/{id}/reativar" : "/api/fichas/revendedores/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

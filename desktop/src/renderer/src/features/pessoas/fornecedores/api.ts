import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { PedidoDePessoa, PessoaResumo, ResultadoPessoa } from "@/features/pessoas/cadastro";

export const carregarFornecedores = carregarDoServidor<PessoaResumo>((query) => clienteApi().GET("/api/compras/fornecedores", { params: { query } }));

export async function obterFornecedor(id: string) {
  const { data, response } = await clienteApi().GET("/api/compras/fornecedores/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarFornecedor(pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  // A chave de idempotência evita fornecedor duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/compras/fornecedores", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarFornecedor(id: string, pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  const { data, error, response } = await clienteApi().PUT("/api/compras/fornecedores/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoFornecedor(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/compras/fornecedores/{id}/reativar" : "/api/compras/fornecedores/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

import { clienteApi } from "@/lib/api";
import { carregarDoServidor } from "@/grid/servidor";
import { paraResultadoDoSalvar } from "@/form/erros-do-servidor";
import type { PedidoDePessoa, PessoaResumo, ResultadoPessoa } from "@/pessoas/cadastro";
import type { components } from "@shared/api/schema";

// Fornecedor tem os mesmos dados de cliente (a API devolve o mesmo formato), então a tela usa os mesmos tipos.
export type FornecedorResumo = components["schemas"]["FornecedorResumoDto"];
export type FornecedorCompleto = components["schemas"]["FornecedorDto"];

export const carregarFornecedores = carregarDoServidor<PessoaResumo>((query) => clienteApi().GET("/api/fornecedores", { params: { query } }));

export async function obterFornecedor(id: string) {
  const { data, response } = await clienteApi().GET("/api/fornecedores/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarFornecedor(pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  // A chave de idempotência evita fornecedor duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/fornecedores", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarFornecedor(id: string, pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  const { data, error, response } = await clienteApi().PUT("/api/fornecedores/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoFornecedor(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/fornecedores/{id}/reativar" : "/api/fornecedores/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

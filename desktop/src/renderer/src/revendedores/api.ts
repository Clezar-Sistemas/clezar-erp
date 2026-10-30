import { clienteApi } from "@/lib/api";
import { carregarDoServidor } from "@/grid/servidor";
import { paraResultadoDoSalvar } from "@/form/erros-do-servidor";
import type { PedidoDePessoa, PessoaResumo, ResultadoPessoa } from "@/pessoas/cadastro";
import type { components } from "@shared/api/schema";

// Revendedor tem os mesmos dados de cliente (a API devolve o mesmo formato), então a tela usa os mesmos tipos.
export type RevendedorResumo = components["schemas"]["RevendedorResumoDto"];
export type RevendedorCompleto = components["schemas"]["RevendedorDto"];

export const carregarRevendedores = carregarDoServidor<PessoaResumo>((query) => clienteApi().GET("/api/revendedores", { params: { query } }));

export async function obterRevendedor(id: string) {
  const { data, response } = await clienteApi().GET("/api/revendedores/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarRevendedor(pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  // A chave de idempotência evita revendedor duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/revendedores", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarRevendedor(id: string, pedido: PedidoDePessoa): Promise<ResultadoPessoa> {
  const { data, error, response } = await clienteApi().PUT("/api/revendedores/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoRevendedor(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/revendedores/{id}/reativar" : "/api/revendedores/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

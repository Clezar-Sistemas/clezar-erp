import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { PedidoDeRegistro, RegistroResumo, ResultadoDoRegistro } from "@/features/estoque/cadastro";

export const carregarColecoes = carregarDoServidor<RegistroResumo>((query) => clienteApi().GET("/api/estoque/colecoes", { params: { query } }));

export async function obterColecao(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/colecoes/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarColecao(pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro> {
  // A chave de idempotência evita registro duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/colecoes", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarColecao(id: string, pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/colecoes/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDaColecao(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/colecoes/{id}/reativar" : "/api/estoque/colecoes/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

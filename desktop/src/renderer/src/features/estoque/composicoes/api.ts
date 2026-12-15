import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { PedidoDeRegistro, RegistroResumo, ResultadoDoRegistro } from "@/features/estoque/cadastro";

export const carregarComposicoes = carregarDoServidor<RegistroResumo>((query) => clienteApi().GET("/api/estoque/composicoes", { params: { query } }));

export async function obterComposicao(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/composicoes/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarComposicao(pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro> {
  // A chave de idempotência evita registro duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/composicoes", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarComposicao(id: string, pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/composicoes/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDaComposicao(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/composicoes/{id}/reativar" : "/api/estoque/composicoes/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

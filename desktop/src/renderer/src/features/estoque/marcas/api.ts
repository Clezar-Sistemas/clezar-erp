import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { PedidoDeRegistro, RegistroResumo, ResultadoDoRegistro } from "@/features/estoque/cadastro";

export const carregarMarcas = carregarDoServidor<RegistroResumo>((query) => clienteApi().GET("/api/estoque/marcas", { params: { query } }));

export async function obterMarca(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/marcas/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarMarca(pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro> {
  // A chave de idempotência evita registro duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/marcas", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarMarca(id: string, pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/marcas/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDaMarca(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/marcas/{id}/reativar" : "/api/estoque/marcas/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

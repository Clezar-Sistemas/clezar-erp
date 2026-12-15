import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type ProdutoCompleto = components["schemas"]["ProdutoDto"];
export type ProdutoResumo = components["schemas"]["ProdutoResumoDto"];
export type PedidoDeProduto = components["schemas"]["ProdutoRequest"];
export type SkuDoProduto = components["schemas"]["SkuDto"];
export type ImagemDoProduto = components["schemas"]["ImagemDto"];
export type ResultadoDoProduto = ResultadoDoSalvar & { registro?: ProdutoCompleto };

export const carregarProdutos = carregarDoServidor<ProdutoResumo>((query) => clienteApi().GET("/api/estoque/produtos", { params: { query } }));

export async function obterProduto(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/produtos/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarProduto(pedido: PedidoDeProduto): Promise<ResultadoDoProduto> {
  // A chave de idempotência evita produto duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/produtos", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarProduto(id: string, pedido: PedidoDeProduto): Promise<ResultadoDoProduto> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/produtos/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoProduto(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/produtos/{id}/reativar" : "/api/estoque/produtos/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

/** Envia uma foto (já reduzida) ao produto; devolve o produto com as fotos atualizadas, ou nada se falhou. `erro` traz o motivo. */
export async function adicionarImagem(id: string, dadosBase64: string): Promise<{ produto?: ProdutoCompleto; erro?: string }> {
  const { data, error, response } = await clienteApi().POST("/api/estoque/produtos/{id}/imagens", { params: { path: { id } }, body: { dadosBase64 } });
  if (data) return { produto: data };
  const resultado = paraResultadoDoSalvar(response.status, error as CorpoDeErro);
  return { erro: resultado.ok ? undefined : (resultado.campos?.imagens ?? resultado.campos?.dadosBase64 ?? resultado.erro) };
}

export async function removerImagem(id: string, imagemId: string): Promise<ProdutoCompleto | undefined> {
  const { data } = await clienteApi().DELETE("/api/estoque/produtos/{id}/imagens/{imagemId}", { params: { path: { id, imagemId } } });
  return data;
}

export async function reordenarImagens(id: string, imagemIds: string[]): Promise<ProdutoCompleto | undefined> {
  const { data } = await clienteApi().PUT("/api/estoque/produtos/{id}/imagens/ordem", { params: { path: { id } }, body: { imagemIds } });
  return data;
}

export async function tornarImagemPrincipal(id: string, imagemId: string): Promise<ProdutoCompleto | undefined> {
  const { data } = await clienteApi().POST("/api/estoque/produtos/{id}/imagens/{imagemId}/principal", { params: { path: { id, imagemId } } });
  return data;
}

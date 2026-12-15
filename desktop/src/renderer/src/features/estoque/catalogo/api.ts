import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";
import type { DadosDoCatalogo, Documento } from "./modelo";

export type ModeloResumo = components["schemas"]["ModeloDeCatalogoResumoDto"];
export type Modelo = components["schemas"]["ModeloDeCatalogoDto"];
export type Selecao = components["schemas"]["SelecaoDoCatalogoRequest"];
export type PedidoDeModelo = { nome: string; versao: number | string | null; documento: Documento };
export type ResultadoDoModelo = ResultadoDoSalvar & { registro?: Modelo };

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export const carregarModelos = carregarDoServidor<ModeloResumo>((query) => clienteApi().GET("/api/estoque/modelos-de-catalogo", { params: { query } }));

export async function obterModelo(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/modelos-de-catalogo/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export async function criarModelo(pedido: PedidoDeModelo): Promise<ResultadoDoModelo> {
  // A chave de idempotência evita modelo duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/modelos-de-catalogo", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarModelo(id: string, pedido: PedidoDeModelo): Promise<ResultadoDoModelo> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/modelos-de-catalogo/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoModelo(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/modelos-de-catalogo/{id}/reativar" : "/api/estoque/modelos-de-catalogo/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

export async function enviarImagemDoModelo(dadosBase64: string) {
  const { data } = await clienteApi().POST("/api/estoque/modelos-de-catalogo/imagens", { body: { dadosBase64 } });
  return data ?? null;
}

/** Os arquivos das imagens do modelo (chave → base64). */
export async function obterImagensDoModelo(id: string): Promise<Record<string, string> | null> {
  const { data } = await clienteApi().GET("/api/estoque/modelos-de-catalogo/{id}/imagens", { params: { path: { id } } });
  return data?.imagens ?? null;
}

export async function obterDadosDoCatalogo(selecao: Selecao): Promise<DadosDoCatalogo> {
  const { data } = await clienteApi().POST("/api/estoque/catalogo/dados", { body: selecao });
  if (!data) throw new Error("Não foi possível montar o catálogo.");
  return data;
}

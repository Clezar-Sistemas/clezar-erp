import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type Selo = components["schemas"]["SeloDto"];
export type SeloResumo = components["schemas"]["SeloResumoDto"];
/** `imagem` segue `imagemDoPedido`: base64 novo, vazio para tirar, nulo para manter. */
export type PedidoDeSelo = { nome: string; versao: number | string | null; imagem: string | null };
export type ResultadoDoSelo = ResultadoDoSalvar & { registro?: Selo; imagemFalhou?: boolean };

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export const carregarSelos = carregarDoServidor<SeloResumo>((query) => clienteApi().GET("/api/estoque/selos", { params: { query } }));

export async function obterSelo(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/selos/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

/** A imagem vai depois do cadastro; se ela não subir, o selo continua salvo e a tela avisa. */
async function comImagem(selo: Selo, imagem: string | null): Promise<ResultadoDoSelo> {
  // Nada a fazer: manteve a que estava, ou tirar de quem não tem.
  if (imagem === null || (imagem === "" && !selo.imagemUrl)) return { ok: true, registro: selo };
  const caminho = { params: { path: { id: selo.id } } };
  const { data } = imagem ? await clienteApi().PUT("/api/estoque/selos/{id}/imagem", { ...caminho, body: { dadosBase64: imagem } }) : await clienteApi().DELETE("/api/estoque/selos/{id}/imagem", caminho);
  return data ? { ok: true, registro: data } : { ok: true, registro: selo, imagemFalhou: true };
}

export async function criarSelo(pedido: PedidoDeSelo): Promise<ResultadoDoSelo> {
  // A chave de idempotência evita registro duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/selos", { body: { nome: pedido.nome, versao: null }, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? comImagem(data, pedido.imagem) : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarSelo(id: string, pedido: PedidoDeSelo): Promise<ResultadoDoSelo> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/selos/{id}", { params: { path: { id } }, body: { nome: pedido.nome, versao: pedido.versao } });
  return data ? comImagem(data, pedido.imagem) : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoSelo(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/selos/{id}/reativar" : "/api/estoque/selos/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

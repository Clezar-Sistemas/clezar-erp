import type { components } from "@comum/api/schema";
import { errosPorCampo } from "@/shared/form/erros-do-servidor";
import { clienteApi } from "@/shared/lib/api";
import { classificarResposta } from "@/shared/lib/erros";

export type Conversa = components["schemas"]["ConversaDto"];
export type Balao = components["schemas"]["BalaoDaConversaDto"];

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

function motivo(status: number, corpo: CorpoDeErro): string {
  const regra = Object.values(errosPorCampo(corpo))[0];
  if (regra) return regra;
  const erro = classificarResposta(status, corpo);
  return erro.detalhe ?? erro.titulo;
}

export async function listarConversas(busca?: string): Promise<Conversa[] | null> {
  const { data } = await clienteApi().GET("/api/whatsapp/conversas", { params: { query: busca ? { busca } : {} } });
  return data ?? null;
}

export async function listarBaloes(id: string): Promise<Balao[] | null> {
  const { data } = await clienteApi().GET("/api/whatsapp/conversas/{id}/mensagens", { params: { path: { id } } });
  return data ?? null;
}

/** Devolve nulo se a resposta entrou na fila, ou o texto do problema (vai para um toast). */
export async function responder(id: string, texto: string, fotoBase64: string | null): Promise<string | null> {
  const { data, error, response } = await clienteApi().POST("/api/whatsapp/conversas/{id}/mensagens", { params: { path: { id } }, body: { texto, fotoBase64 } });
  return data ? null : motivo(response.status, error as CorpoDeErro);
}

export async function marcarLida(id: string): Promise<void> {
  await clienteApi().POST("/api/whatsapp/conversas/{id}/lida", { params: { path: { id } } });
}

export async function vincularCliente(id: string, clienteId: string | null): Promise<string | null> {
  const { data, error, response } = await clienteApi().PUT("/api/whatsapp/conversas/{id}/cliente", { params: { path: { id } }, body: { clienteId } });
  return data ? null : motivo(response.status, error as CorpoDeErro);
}

export async function vincularRevendedor(id: string, revendedorId: string | null): Promise<string | null> {
  const { data, error, response } = await clienteApi().PUT("/api/whatsapp/conversas/{id}/revendedor", { params: { path: { id } }, body: { revendedorId } });
  return data ? null : motivo(response.status, error as CorpoDeErro);
}

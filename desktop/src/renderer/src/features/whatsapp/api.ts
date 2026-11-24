import type { components } from "@comum/api/schema";
import { errosPorCampo } from "@/shared/form/erros-do-servidor";
import { clienteApi } from "@/shared/lib/api";
import { classificarResposta } from "@/shared/lib/erros";

export type NumeroDeWhatsapp = components["schemas"]["NumeroDeWhatsappDto"];
export type PedidoDeNumero = components["schemas"]["NumeroDeWhatsappRequest"];
export type MensagemDeWhatsapp = components["schemas"]["MensagemDeWhatsappDto"];
export type PedidoDeMensagem = components["schemas"]["MensagemDeWhatsappRequest"];

/** Todo resultado de ação tem a mesma forma: o valor, ou o texto que a pessoa precisa ler (vai para um toast). */
export type ResultadoDaAcao<T> = { ok: true; valor: T } | { ok: false; erro: string };

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

function falha(status: number, corpo: CorpoDeErro): { ok: false; erro: string } {
  // A regra do servidor ("Desconecte o número antes de remover.") vem no campo; é ela que a pessoa precisa ler.
  const regra = Object.values(errosPorCampo(corpo))[0];
  if (regra) return { ok: false, erro: regra };
  const erro = classificarResposta(status, corpo);
  return { ok: false, erro: erro.rastreio ? `${erro.detalhe} Código: ${erro.rastreio}` : (erro.detalhe ?? erro.titulo) };
}

export async function listarNumeros(): Promise<NumeroDeWhatsapp[] | null> {
  const { data } = await clienteApi().GET("/api/whatsapp/numeros");
  return data ?? null;
}

export async function criarNumero(pedido: PedidoDeNumero): Promise<ResultadoDaAcao<NumeroDeWhatsapp>> {
  const { data, error, response } = await clienteApi().POST("/api/whatsapp/numeros", { body: pedido });
  return data ? { ok: true, valor: data } : falha(response.status, error as CorpoDeErro);
}

export async function conectarNumero(id: string): Promise<ResultadoDaAcao<NumeroDeWhatsapp>> {
  const { data, error, response } = await clienteApi().POST("/api/whatsapp/numeros/{id}/conectar", { params: { path: { id } } });
  return data ? { ok: true, valor: data } : falha(response.status, error as CorpoDeErro);
}

export async function desconectarNumero(id: string): Promise<ResultadoDaAcao<NumeroDeWhatsapp>> {
  const { data, error, response } = await clienteApi().POST("/api/whatsapp/numeros/{id}/desconectar", { params: { path: { id } } });
  return data ? { ok: true, valor: data } : falha(response.status, error as CorpoDeErro);
}

export async function removerNumero(id: string): Promise<ResultadoDaAcao<null>> {
  const { error, response } = await clienteApi().DELETE("/api/whatsapp/numeros/{id}", { params: { path: { id } } });
  return response.ok ? { ok: true, valor: null } : falha(response.status, error as CorpoDeErro);
}

export async function listarMensagens(): Promise<MensagemDeWhatsapp[] | null> {
  const { data } = await clienteApi().GET("/api/whatsapp/mensagens", { params: { query: {} } });
  return data ?? null;
}

/** Põe a mensagem na fila do número escolhido: ela sai em instantes, com a espera e o "digitando" do ADR 0018. */
export async function enfileirarMensagem(pedido: PedidoDeMensagem): Promise<ResultadoDaAcao<MensagemDeWhatsapp>> {
  const { data, error, response } = await clienteApi().POST("/api/whatsapp/mensagens", { body: pedido });
  return data ? { ok: true, valor: data } : falha(response.status, error as CorpoDeErro);
}

import { clienteApi } from "@/shared/lib/api";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type Integracao = components["schemas"]["IntegracaoDto"];
export interface PedidoDeIntegracao {
  ativo: boolean;
  /** Campo → valor. Segredo em branco mantém o já salvo. */
  valores: Record<string, string>;
  versao: number | string | null;
}
export type ResultadoDaIntegracao = ResultadoDoSalvar & { registro?: Integracao };

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function listarIntegracoes(): Promise<Integracao[] | null> {
  const { data } = await clienteApi().GET("/api/administracao/integracoes");
  return data ?? null;
}

export async function obterIntegracao(id: string) {
  const { data, response } = await clienteApi().GET("/api/administracao/integracoes/{chave}", { params: { path: { chave: id } } });
  return { registro: data, status: response.status };
}

export async function salvarIntegracao(id: string, pedido: PedidoDeIntegracao): Promise<ResultadoDaIntegracao> {
  const { data, error, response } = await clienteApi().PUT("/api/administracao/integracoes/{chave}", { params: { path: { chave: id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

/** Integração não se cria por tela: ela vem do catálogo do servidor. */
export async function criarIntegracao(): Promise<ResultadoDaIntegracao> {
  return { ok: false, erro: "As integrações vêm prontas do catálogo; abra uma da lista para configurar." };
}

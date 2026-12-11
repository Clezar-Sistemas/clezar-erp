import { clienteApi } from "@/shared/lib/api";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type ParametrosDeEncomendas = components["schemas"]["ConfiguracaoDeVendasDto"];
type Pedido = components["schemas"]["ConfiguracaoDeVendasRequest"];
export type PedidoDeParametros = Pick<Pedido, "diasDeAlertaDeEncomenda" | "mensagemDeEncomendaParcial" | "mensagemDeEncomendaConcluida">;

export async function obterParametrosDeEncomendas(): Promise<ParametrosDeEncomendas | null> {
  const { data } = await clienteApi().GET("/api/vendas/configuracao");
  return data ?? null;
}

/** A empresa tem um registro só de parâmetros: o que é de venda volta como está no servidor agora. */
export async function salvarParametrosDeEncomendas(pedido: PedidoDeParametros): Promise<{ ok: true; registro: ParametrosDeEncomendas } | Extract<ResultadoDoSalvar, { ok: false }>> {
  const atual = await obterParametrosDeEncomendas();
  if (!atual) return { ok: false, erro: "Não foi possível salvar a configuração." };
  const { data, error, response } = await clienteApi().PUT("/api/vendas/configuracao", { body: { ...atual, ...pedido } });
  return data ? { ok: true, registro: data } : (paraResultadoDoSalvar(response.status, error as Parameters<typeof paraResultadoDoSalvar>[1]) as Extract<ResultadoDoSalvar, { ok: false }>);
}

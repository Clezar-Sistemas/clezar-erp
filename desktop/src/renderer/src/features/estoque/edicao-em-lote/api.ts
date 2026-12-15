import { clienteApi } from "@/shared/lib/api";
import type { components } from "@comum/api/schema";

export type PedidoDeEdicaoEmLote = components["schemas"]["EdicaoEmLoteRequest"];

type CorpoDeErro = { title?: string; errors?: Record<string, string[]> } | undefined;

export async function editarProdutosEmLote(pedido: PedidoDeEdicaoEmLote): Promise<{ ok: true; alterados: number } | { ok: false; erro: string }> {
  // A chave de idempotência evita aplicar o percentual duas vezes se a resposta se perder.
  const { data, error } = await clienteApi().POST("/api/estoque/produtos/edicao-em-lote", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  if (data) return { ok: true, alterados: Number(data.alterados) };
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? "Não foi possível alterar os produtos." };
}

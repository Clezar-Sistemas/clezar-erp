import type { components } from "@comum/api/schema";
import { clienteApi } from "@/shared/lib/api";

export type PedidoDeInventario = components["schemas"]["InventarioRequest"];
export type Inventario = components["schemas"]["InventarioDto"];

export async function aplicarInventario(pedido: PedidoDeInventario): Promise<{ ok: true; dados: Inventario } | { ok: false; erro: string }> {
  const { data, error } = await clienteApi().POST("/api/estoque/inventario", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  if (data) return { ok: true, dados: data };
  const corpo = error as { title?: string; errors?: Record<string, string[]> } | undefined;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? "Não foi possível aplicar o inventário." };
}

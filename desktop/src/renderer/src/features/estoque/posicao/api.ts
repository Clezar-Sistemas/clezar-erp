import type { components } from "@comum/api/schema";
import { clienteApi } from "@/shared/lib/api";

export type PosicaoDoEstoque = components["schemas"]["PosicaoDoEstoqueDto"];

export async function carregarPosicaoDoEstoque(): Promise<PosicaoDoEstoque | null> {
  const { data } = await clienteApi().GET("/api/estoque/posicao");
  return data ?? null;
}

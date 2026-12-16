import { clienteApi } from "@/shared/lib/api";
import type { FotoDoProdutoNaGaleria } from "@/shared/ui/GaleriaDeFotos";

/** Todas as fotos de um produto para a galeria das telas de lançamento: a principal primeiro. */
export async function carregarFotosDoProduto(produtoId: string): Promise<FotoDoProdutoNaGaleria[]> {
  const { data } = await clienteApi().GET("/api/estoque/produtos/{id}", { params: { path: { id: produtoId } } });
  return data ? [...data.imagens].sort((a, b) => Number(b.principal) - Number(a.principal)) : [];
}

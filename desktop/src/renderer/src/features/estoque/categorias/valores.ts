import { z } from "zod";
import { pedidoDeArvore } from "@/app/categorias/arvore";
import type { CategoriaCompleta, PedidoDeCategoria } from "./api";

export const esquemaDeCategoria = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
  /** O id da categoria de cima; vazio é categoria principal (raiz). */
  parentId: z.string(),
});

export type ValoresDeCategoria = z.infer<typeof esquemaDeCategoria>;

export const VALORES_EM_BRANCO: ValoresDeCategoria = { nome: "", parentId: "" };

export function deCategoriaParaValores(c: CategoriaCompleta): ValoresDeCategoria {
  return { nome: c.nome, parentId: c.parentId ?? "" };
}

/** `versao` é a da categoria que foi carregada para editar; no cadastro novo, nula. */
export function paraPedido(v: ValoresDeCategoria, versao: number | string | null): PedidoDeCategoria {
  return pedidoDeArvore(v, versao);
}

// As regras de escolher e filtrar na árvore são as de toda categoria em árvore (ver app/categorias/arvore).
export { filtrarNaArvore, opcoesDeCategoriaDeCima } from "@/app/categorias/arvore";

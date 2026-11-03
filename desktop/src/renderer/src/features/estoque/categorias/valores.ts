import { z } from "zod";
import type { CategoriaCompleta, CategoriaResumo, PedidoDeCategoria } from "./api";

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
  return { nome: v.nome.trim(), parentId: v.parentId === "" ? null : v.parentId, versao };
}

/**
 * Onde uma categoria pode ser posta: as ativas (mais a de cima atual, mesmo desativada), menos ela mesma e tudo que está
 * abaixo dela, porque pôr uma categoria dentro de si mesma faria um ciclo. O servidor confere tudo de novo.
 */
export function opcoesDeCategoriaDeCima(arvore: CategoriaResumo[], editando: string | null, atual: string): CategoriaResumo[] {
  const bloqueadas = new Set<string>();
  if (editando) {
    bloqueadas.add(editando);
    // A árvore vem com cada categoria antes das suas filhas, então uma passada só acha toda a descendência.
    for (const c of arvore) if (c.parentId && bloqueadas.has(c.parentId)) bloqueadas.add(c.id);
  }
  return arvore.filter((c) => !bloqueadas.has(c.id) && (c.ativo || c.id === atual));
}

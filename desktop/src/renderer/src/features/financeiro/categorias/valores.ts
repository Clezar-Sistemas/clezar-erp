import { z } from "zod";
import { pedidoDeArvore } from "@/app/categorias/arvore";
import type { CategoriaFinanceiraCompleto, PedidoDeCategoriaFinanceira } from "./api";

export const NATUREZAS = [
  { valor: "Receita", rotulo: "Receita" },
  { valor: "Despesa", rotulo: "Despesa" },
];

export const esquemaDeCategoria = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
  /** O id da categoria de cima; vazio é categoria principal (raiz). */
  parentId: z.string(),
  /** Só a categoria principal escolhe; a subcategoria tem a da categoria de cima. */
  natureza: z.enum(["Receita", "Despesa"], { message: "Escolha se é receita ou despesa." }),
});

export type ValoresDeCategoria = z.infer<typeof esquemaDeCategoria>;

export const VALORES_EM_BRANCO: ValoresDeCategoria = { nome: "", parentId: "", natureza: "Despesa" };

export function deCategoriaParaValores(c: CategoriaFinanceiraCompleto): ValoresDeCategoria {
  return { nome: c.nome, parentId: c.parentId ?? "", natureza: c.natureza };
}

/** `versao` é a da categoria que foi carregada para editar; no cadastro novo, nula. */
export function paraPedido(v: ValoresDeCategoria, versao: number | string | null): PedidoDeCategoriaFinanceira {
  return { ...pedidoDeArvore(v, versao), natureza: v.natureza };
}

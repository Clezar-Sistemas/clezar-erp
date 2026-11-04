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

/** Minúsculas e sem acento, para "colecao" achar "Coleção". */
const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * O filtro do seletor de categoria: cada categoria que casa com o texto (no caminho inteiro) vem no lugar dela na árvore, com as de
 * cima e as de baixo (que só dão contexto, `encontrada` falsa). Dois "Curto" de árvores diferentes não ficam soltos e iguais.
 * Mesma regra da listagem do servidor; `categorias` vem na ordem da árvore e já só traz as que podem ser escolhidas.
 */
export function filtrarNaArvore(categorias: CategoriaResumo[], consulta: string): CategoriaResumo[] {
  const q = semAcento(consulta);
  const achadas = new Set(categorias.filter((c) => semAcento(c.caminho).includes(q)).map((c) => c.id));
  const incluidas = new Set(achadas);
  const porId = new Map(categorias.map((c) => [c.id, c]));

  for (const id of achadas) {
    // As de cima: sobe pelos pais que estão entre as escolhíveis.
    for (let pai = porId.get(id)?.parentId; pai && porId.has(pai) && !incluidas.has(pai); pai = porId.get(pai)?.parentId) incluidas.add(pai);
  }
  // As de baixo: em ordem de árvore o pai vem antes dos filhos, então uma passada junta toda a descendência das achadas.
  const abaixo = new Set(achadas);
  for (const c of categorias) {
    if (c.parentId && abaixo.has(c.parentId)) {
      abaixo.add(c.id);
      incluidas.add(c.id);
    }
  }

  return categorias.filter((c) => incluidas.has(c.id)).map((c) => ({ ...c, encontrada: achadas.has(c.id) }));
}

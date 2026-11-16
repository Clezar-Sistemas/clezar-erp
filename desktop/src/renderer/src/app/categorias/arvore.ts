/**
 * O que toda categoria em árvore (de produto, financeira...) tem em comum na tela: a linha da lista e do seletor, e as regras de
 * mostrar, filtrar e escolher na árvore. Cada módulo só liga isto à sua API (ver `features/estoque/categorias` e
 * `features/financeiro/categorias`).
 */

/** A linha da listagem e dos seletores. `nivel` é 1 para a raiz; `encontrada` é falsa nas que vêm só de contexto numa busca. */
export interface ResumoDeCategoria {
  id: string;
  nome: string;
  caminho: string;
  /** O contrato tipa os inteiros como número ou texto. */
  nivel: number | string;
  parentId?: string | null;
  ativo: boolean;
  encontrada: boolean;
}

/** Quantos níveis a árvore aceita (ArvoreDeCategorias.ProfundidadeMaxima, no servidor). */
export const NIVEL_MAXIMO = 8;

/** Os campos que todo formulário de categoria em árvore tem: o nome e a categoria de cima (vazio é categoria principal). */
export interface ValoresDeArvore {
  nome: string;
  parentId: string;
}

/** Onde uma categoria pode ser posta: as ativas (mais a de cima atual, mesmo desativada), menos ela mesma e tudo que está abaixo dela. O servidor confere tudo de novo. */
export function opcoesDeCategoriaDeCima<T extends ResumoDeCategoria>(arvore: T[], editando: string | null, atual: string): T[] {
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
 * O filtro do seletor: cada categoria que casa com o texto (no caminho inteiro) vem no lugar dela na árvore, com as de cima e as de
 * baixo (que só dão contexto, `encontrada` falsa). Dois "Curto" de árvores diferentes não ficam soltos e iguais.
 * Mesma regra da listagem do servidor; `categorias` vem na ordem da árvore e já só traz as que podem ser escolhidas.
 */
export function filtrarNaArvore<T extends ResumoDeCategoria>(categorias: T[], consulta: string): T[] {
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

/** `versao` é a da categoria que foi carregada para editar; no cadastro novo, nula. Vazio em "Dentro de" vira categoria principal (nula). */
export function pedidoDeArvore(v: ValoresDeArvore, versao: number | string | null) {
  return { nome: v.nome.trim(), parentId: v.parentId === "" ? null : v.parentId, versao };
}

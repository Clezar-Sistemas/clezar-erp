import { pertence } from "./indice";
import type { Documento } from "./modelo";

/** A cor de uma categoria: a fixada para ela (ou para a de cima mais próxima); sem isso, as `destaques` se revezam. */
export function corDaCategoria(documento: Pick<Documento, "destaques" | "coresPorCategoria">, categoria: string | undefined, posicao: number): string {
  const fixadas = Object.entries(documento.coresPorCategoria ?? {}).filter(([nome]) => categoria !== undefined && pertence(categoria, nome));
  const maisProxima = fixadas.sort(([a], [b]) => b.length - a.length)[0];
  return maisProxima?.[1] ?? documento.destaques[posicao % documento.destaques.length] ?? "#2f5fd0";
}

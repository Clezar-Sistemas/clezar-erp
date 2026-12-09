import { textoDaCelula } from "@/shared/lib/exportar";
import type { ColunaGrid, PaginaGrid, ParamsGrid } from "./logica";

/** O maior tamanho de página que o servidor aceita, e o teto de linhas de uma exportação. */
const POR_PAGINA = 100;
const MAXIMO_DE_LINHAS = 20_000;

/** Todas as linhas da busca, dos filtros e da ordem de agora (não só a página à vista), já como texto das colunas visíveis. */
export async function linhasParaExportar<T>(colunas: ColunaGrid<T>[], carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<T>>, params: ParamsGrid): Promise<string[][]> {
  const sinal = new AbortController().signal;
  const itens: T[] = [];
  for (let pagina = 1; itens.length < MAXIMO_DE_LINHAS; pagina++) {
    const resposta = await carregar({ ...params, pagina, tamanho: POR_PAGINA }, sinal);
    itens.push(...resposta.itens);
    if (resposta.itens.length === 0 || itens.length >= resposta.total) break;
  }
  return [colunas.map((c) => c.titulo), ...itens.map((linha) => colunas.map((c) => textoDaCelula(c.celula(linha))))];
}

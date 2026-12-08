import type { DestinoDaFolha, ItemDoIndice, ItemEscrito, OpcoesDoIndice } from "./modelo";

/** O caminho é a categoria pedida ou uma subcategoria dela. */
export const pertence = (caminho: string, categoria: string) => caminho === categoria || caminho.startsWith(`${categoria} › `);

/** Juntando as principais, vale a primeira página de cada uma. */
function categorias(itens: ItemDoIndice[], opcoes: OpcoesDoIndice): ItemDoIndice[] {
  const visiveis = itens.filter((item) => !opcoes.ocultas?.some((categoria) => pertence(item.nome, categoria)));
  if (!opcoes.nomes) return visiveis;
  const partes = (nome: string) => nome.split(" › ");
  if (opcoes.nomes === "ultimo") return visiveis.map((item) => ({ ...item, nome: partes(item.nome).at(-1)! }));

  const principais = new Map<string, ItemDoIndice>();
  for (const item of visiveis) {
    const nome = partes(item.nome)[0]!;
    if (!principais.has(nome)) principais.set(nome, { ...item, nome });
  }
  return [...principais.values()];
}

/** Um item na tela: o texto escrito sem destino não tem página nem link. */
export type LinhaDoIndice = Omit<ItemDoIndice, "pagina" | "ancora"> & { pagina?: number; ancora?: string };

/** Item cujo destino não está neste catálogo (página de uma categoria que ficou de fora) não aparece. */
function escritos(itens: ItemEscrito[], folhas: DestinoDaFolha[], destaque: string): LinhaDoIndice[] {
  return itens.flatMap((item): LinhaDoIndice[] => {
    if (!item.paginaId && !item.pagina) return [{ nome: item.texto, destaque }];
    const posicao = item.paginaId ? folhas.findIndex((f) => f.paginaId === item.paginaId) : item.pagina! - 1;
    const folha = folhas[posicao];
    return folha ? [{ nome: item.texto, pagina: posicao + 1, ancora: folha.ancora, destaque: folha.destaque }] : [];
  });
}

/** O que o índice mostra, depois das escolhas do modelo. */
export function itensDoIndice(automaticos: ItemDoIndice[], opcoes: OpcoesDoIndice = {}, folhas: DestinoDaFolha[] = [], destaque = ""): LinhaDoIndice[] {
  const dasCategorias = opcoes.semCategorias ? [] : categorias(automaticos, opcoes);
  const aMao = escritos(opcoes.escritos ?? [], folhas, destaque);
  return opcoes.escritosDepois ? [...dasCategorias, ...aMao] : [...aMao, ...dasCategorias];
}

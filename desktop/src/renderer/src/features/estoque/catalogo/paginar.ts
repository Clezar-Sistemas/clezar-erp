import type { Contexto, DadosDoCatalogo, Documento, Pagina, ProdutoDoCatalogo, SecaoDoCatalogo, TipoDePreco } from "./modelo";

/** Uma folha pronta para desenhar: a página do modelo, o contexto dela e, nas de produtos, os que cabem nela. */
export interface Folha {
  pagina: Pagina;
  contexto: Contexto;
  produtos: ProdutoDoCatalogo[];
  /** A primeira folha de uma categoria: o destino dos links do índice. */
  ancora?: string;
}

export const ancoraDaSecao = (indice: number) => `categoria-${indice + 1}`;

function emLotes<T>(lista: T[], tamanho: number): T[][] {
  return Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));
}

/** Os tamanhos de todos os produtos, sem repetir; só números, em ordem crescente, senão na ordem em que aparecem. */
export function tamanhosDoCatalogo(secoes: SecaoDoCatalogo[]): string[] {
  const todos = [...new Set(secoes.flatMap((s) => s.produtos.flatMap((p) => p.tamanhos)))];
  return todos.every((t) => /^\d+$/.test(t)) ? todos.sort((a, b) => Number(a) - Number(b)) : todos;
}

/** Monta as folhas do catálogo: as páginas fixas uma vez, as de produtos quantas forem precisas, por categoria. */
export function paginar(documento: Documento, dados: DadosDoCatalogo, preco: TipoDePreco, imagens: Record<string, string> = {}): Folha[] {
  const destaque = (i: number) => documento.destaques[i % documento.destaques.length] ?? "#2f5fd0";

  // Primeira passada: quantas folhas há e onde cada categoria começa (o índice, que costuma vir antes, precisa disso).
  const plano: { pagina: Pagina; secao?: number; produtos: ProdutoDoCatalogo[]; primeira?: boolean }[] = [];
  for (const pagina of documento.paginas) {
    if (pagina.tipo !== "produtos" || !pagina.area) {
      plano.push({ pagina, produtos: [] });
      continue;
    }
    const porFolha = Math.max(1, pagina.area.colunas * pagina.area.linhas);
    dados.secoes.forEach((s, secao) => emLotes(s.produtos, porFolha).forEach((produtos, i) => plano.push({ pagina, secao, produtos, primeira: i === 0 })));
  }

  const indice = dados.secoes.flatMap((s, i) => {
    const folha = plano.findIndex((f) => f.secao === i);
    return folha < 0 ? [] : [{ nome: s.nome, pagina: folha + 1, destaque: destaque(i) }];
  });
  const tamanhos = tamanhosDoCatalogo(dados.secoes);
  const comAncora = new Set<number>();

  return plano.map((f, i) => {
    let ancora: string | undefined;
    if (f.primeira && f.secao !== undefined && !comAncora.has(f.secao)) {
      comAncora.add(f.secao);
      ancora = ancoraDaSecao(f.secao);
    }
    return {
      pagina: f.pagina,
      produtos: f.produtos,
      ancora,
      contexto: {
        empresa: dados.empresa,
        preco,
        pagina: i + 1,
        secao: f.secao === undefined ? undefined : dados.secoes[f.secao],
        destaque: destaque(f.secao ?? 0),
        imagens,
        indice,
        tamanhos,
      },
    };
  });
}

/** Produtos inventados, para o editor mostrar o desenho antes de haver produtos cadastrados. */
export function dadosDeExemplo(empresa?: DadosDoCatalogo["empresa"]): DadosDoCatalogo {
  const produto = (n: number): ProdutoDoCatalogo => ({
    id: `exemplo-${n}`,
    referencia: `REF-0000${n}`,
    nome: `Produto de exemplo ${n}`,
    precoVarejo: 52.9,
    precoAtacado: 39.9,
    colecao: "Coleção",
    composicao: "100% algodão",
    imagemUrl: null,
    tamanhos: ["2", "4", "6", "8"],
    tamanhosComEstoque: ["2", "4"],
    selos: n === 1 ? [{ nome: "Selo de exemplo", imagemUrl: null }] : [],
  });
  return {
    empresa: empresa ?? { nome: "Sua empresa", logoUrl: null, cor: null, whatsapp: "48999999999", instagram: "suaempresa", endereco: "Rua Exemplo, 100" },
    secoes: [{ nome: "Categoria de exemplo", produtos: [1, 2, 3, 4].map(produto) }],
  };
}

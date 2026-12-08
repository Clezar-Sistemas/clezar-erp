import { corDaCategoria } from "./cores";
import { pertence } from "./indice";
import { papelDe, type Contexto, type DadosDoCatalogo, type DestinoDaFolha, type Documento, type Pagina, type ProdutoDoCatalogo, type SecaoDoCatalogo, type TipoDePreco } from "./modelo";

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

export const categoriaDaPagina = (pagina: Pagina) => (pagina.tipo === "fixa" ? pagina.antesDaCategoria : undefined);

/** A seção que uma página ancorada numa categoria antecede, entre as do catálogo; -1 se a categoria não entrou. */
export const secaoDe = (secoes: SecaoDoCatalogo[], categoria: string) => secoes.findIndex((s) => pertence(s.nome, categoria));

/** Monta as folhas do catálogo: as páginas fixas uma vez, as de produtos quantas forem precisas, por categoria. */
export function paginar(documento: Documento, dados: DadosDoCatalogo, preco: TipoDePreco, imagens: Record<string, string> = {}): Folha[] {
  const destaque = (i: number) => corDaCategoria(documento, dados.secoes[i]?.nome, i);

  // Primeira passada: quantas folhas há e onde cada categoria começa (o índice, que costuma vir antes, precisa disso).
  type Planejada = { pagina: Pagina; secao?: number; produtos: ProdutoDoCatalogo[]; primeira?: boolean };
  const ordem: Planejada[] = [];
  for (const pagina of documento.paginas) {
    if (categoriaDaPagina(pagina)) continue;
    if (pagina.tipo !== "produtos" || !pagina.area) {
      ordem.push({ pagina, produtos: [] });
      continue;
    }
    const porFolha = Math.max(1, pagina.area.colunas * pagina.area.linhas);
    dados.secoes.forEach((s, secao) => emLotes(s.produtos, porFolha).forEach((produtos, i) => ordem.push({ pagina, secao, produtos, primeira: i === 0 })));
  }

  // As páginas presas a uma categoria entram logo antes da primeira folha dela, na ordem do modelo.
  const antes = new Map<number, Planejada[]>();
  for (const pagina of documento.paginas) {
    const categoria = categoriaDaPagina(pagina);
    const secao = categoria ? secaoDe(dados.secoes, categoria) : -1;
    if (secao >= 0) antes.set(secao, [...(antes.get(secao) ?? []), { pagina, secao, produtos: [], primeira: true }]);
  }
  const plano = ordem.flatMap((f) => {
    const presas = f.secao === undefined ? undefined : antes.get(f.secao);
    if (!presas) return [f];
    antes.delete(f.secao!);
    return [...presas, f];
  });

  const indice = dados.secoes.flatMap((s, i) => {
    const folha = plano.findIndex((f) => f.secao === i);
    return folha < 0 ? [] : [{ nome: s.nome, pagina: folha + 1, destaque: destaque(i), ancora: ancoraDaSecao(i) }];
  });
  const todosOsTamanhos = tamanhosDoCatalogo(dados.secoes);
  const comAncora = new Set<number>();
  const ancoras = plano.map((f) => {
    if (!f.primeira || f.secao === undefined || comAncora.has(f.secao)) return undefined;
    comAncora.add(f.secao);
    return ancoraDaSecao(f.secao);
  });
  const folhas = plano.map((f, i) => ({ paginaId: f.pagina.id, ancora: ancoras[i] ?? `pagina-${i + 1}`, destaque: destaque(f.secao ?? 0) }));
  const apontadas = folhasApontadas(documento, folhas);

  return plano.map((f, i) => ({
    pagina: f.pagina,
    produtos: f.produtos,
    // Só leva âncora a folha que abre uma categoria ou para onde um link leva.
    ancora: ancoras[i] ?? (apontadas.has(i) ? folhas[i]!.ancora : undefined),
    contexto: {
      empresa: dados.empresa,
      preco,
      pagina: i + 1,
      secao: f.secao === undefined ? undefined : dados.secoes[f.secao],
      destaque: folhas[i]!.destaque,
      imagens,
      indice,
      folhas,
      papel: papelDe(documento),
      tamanhos: f.secao === undefined ? todosOsTamanhos : tamanhosDoCatalogo([dados.secoes[f.secao]!]),
    },
  }));
}

/** As posições das folhas para onde os links do modelo (elementos e itens escritos do índice) levam. */
function folhasApontadas(documento: Documento, folhas: DestinoDaFolha[]): Set<number> {
  const elementos = [...documento.paginas.flatMap((p) => p.elementos), ...documento.cartao.elementos];
  const destinos = elementos.flatMap((e) => [...(e.indice?.escritos ?? []), ...(e.link === "pagina" ? [{ paginaId: e.linkPaginaId, pagina: undefined }] : [])]);
  return new Set(destinos.map((d) => (d.paginaId ? folhas.findIndex((f) => f.paginaId === d.paginaId) : (d.pagina ?? 0) - 1)));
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
    outrasFotos: [],
    cadastradoEm: "2026-01-01T00:00:00Z",
    tamanhos: ["2", "4", "6", "8"],
    tamanhosComEstoque: ["2", "4"],
    selos: n === 1 ? [{ nome: "Selo de exemplo", imagemUrl: null }] : [],
  });
  return {
    empresa: empresa ?? { nome: "Sua empresa", logoUrl: null, cor: null, whatsapp: "48999999999", instagram: "suaempresa", endereco: "Rua Exemplo, 100" },
    secoes: [{ nome: "Categoria de exemplo", produtos: [1, 2, 3, 4].map(produto) }],
  };
}

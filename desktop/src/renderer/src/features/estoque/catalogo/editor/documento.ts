import { FOLHA, novoId, type Documento, type Elemento, type Pagina, type TipoDeElemento } from "../modelo";

/** As mudanças no modelo, sem tela. Todas devolvem um documento novo (é o que permite desfazer). */

/** O que está na prancheta: o cartão do produto ou uma página (pelo id). */
export const CARTAO = "cartao";

export function tamanhoDaSuperficie(d: Documento, superficie: string) {
  return superficie === CARTAO ? { largura: d.cartao.largura, altura: d.cartao.altura } : FOLHA;
}

export function elementosDe(d: Documento, superficie: string): Elemento[] {
  return superficie === CARTAO ? d.cartao.elementos : (d.paginas.find((p) => p.id === superficie)?.elementos ?? []);
}

export function comElementos(d: Documento, superficie: string, mudar: (elementos: Elemento[]) => Elemento[]): Documento {
  if (superficie === CARTAO) return { ...d, cartao: { ...d.cartao, elementos: mudar(d.cartao.elementos) } };
  return { ...d, paginas: d.paginas.map((p) => (p.id === superficie ? { ...p, elementos: mudar(p.elementos) } : p)) };
}

export function mudarElementos(d: Documento, superficie: string, ids: string[], mudanca: Partial<Elemento>): Documento {
  return comElementos(d, superficie, (es) => es.map((e) => (ids.includes(e.id) ? { ...e, ...mudanca } : e)));
}

export function mudarPagina(d: Documento, id: string, mudanca: Partial<Pagina>): Documento {
  return { ...d, paginas: d.paginas.map((p) => (p.id === id ? { ...p, ...mudanca } : p)) };
}

/** Leva os elementos para outra camada: o último da lista fica por cima. */
export function reordenar(d: Documento, superficie: string, ids: string[], para: "frente" | "avancar" | "recuar" | "fundo"): Documento {
  return comElementos(d, superficie, (es) => {
    const marcados = es.filter((e) => ids.includes(e.id));
    const resto = es.filter((e) => !ids.includes(e.id));
    if (marcados.length === 0) return es;
    if (para === "frente") return [...resto, ...marcados];
    if (para === "fundo") return [...marcados, ...resto];
    const primeiro = es.findIndex((e) => ids.includes(e.id));
    const posicao = es.slice(0, primeiro).filter((e) => !ids.includes(e.id)).length + (para === "avancar" ? 1 : -1);
    const destino = Math.max(0, Math.min(resto.length, posicao));
    return [...resto.slice(0, destino), ...marcados, ...resto.slice(destino)];
  });
}

/** Cola cópias (um pouco deslocadas) e diz os ids novos, para já saírem selecionadas. */
export function colar(d: Documento, superficie: string, copiados: Elemento[]): { documento: Documento; ids: string[] } {
  const novos = copiados.map((e) => ({ ...e, id: novoId(), x: e.x + 4, y: e.y + 4 }));
  return { documento: comElementos(d, superficie, (es) => [...es, ...novos]), ids: novos.map((e) => e.id) };
}

export type Alinhamento = "esquerda" | "centro" | "direita" | "topo" | "meio" | "base";

/** Alinha em relação à folha (ou ao cartão). */
export function alinhar(d: Documento, superficie: string, ids: string[], onde: Alinhamento): Documento {
  const { largura, altura } = tamanhoDaSuperficie(d, superficie);
  return comElementos(d, superficie, (es) =>
    es.map((e) => {
      if (!ids.includes(e.id)) return e;
      if (onde === "esquerda") return { ...e, x: 0 };
      if (onde === "centro") return { ...e, x: (largura - e.largura) / 2 };
      if (onde === "direita") return { ...e, x: largura - e.largura };
      if (onde === "topo") return { ...e, y: 0 };
      if (onde === "meio") return { ...e, y: (altura - e.altura) / 2 };
      return { ...e, y: altura - e.altura };
    }),
  );
}

export type Novidade = "texto" | "retangulo" | "circulo" | "logo" | "botao" | "indice" | "tamanhos" | "foto" | "selos" | "arquivo";

/** Um elemento novo, no meio da superfície, já visível. */
export function novoElemento(d: Documento, superficie: string, qual: Novidade, imagemChave?: string): Elemento {
  const area = tamanhoDaSuperficie(d, superficie);
  const fonte = "Helvetica, Arial, sans-serif";
  const base = (tipo: TipoDeElemento, largura: number, altura: number) => ({
    id: novoId(), tipo, largura, altura, x: Math.round((area.largura - largura) / 2), y: Math.round((area.altura - altura) / 2),
  });
  switch (qual) {
    case "texto": return { ...base("texto", 60, 10), texto: "Novo texto", fonte, tamanho: 12, cor: "#232733", alinhamento: "left" };
    case "retangulo": return { ...base("forma", 40, 25), fundo: "destaque-suave" };
    case "circulo": return { ...base("forma", 30, 30), fundo: "destaque-suave", raio: 200 };
    case "logo": return { ...base("imagem", 40, 30), origem: "logo", ajuste: "contain" };
    case "foto": return { ...base("imagem", 50, 50), origem: "foto", ajuste: "contain" };
    case "arquivo": return { ...base("imagem", 60, 45), origem: "arquivo", ajuste: "contain", imagemChave };
    case "botao": return { ...base("botao", 60, 10), texto: "PEDIR PELO WHATSAPP", link: "whatsapp", mensagem: "Olá! Vi o catálogo.", fundo: "#3d8a4e", cor: "#ffffff", fonte, tamanho: 9, negrito: true, raio: 20 };
    case "indice": return { ...base("indice", 120, 60), fonte, tamanho: 10, negrito: true };
    case "tamanhos": return { ...base("tamanhos", 150, 40), fonte, tamanho: 16, negrito: true };
    case "selos": return { ...base("selos", 40, 20), fonte, tamanho: 7, negrito: true, cor: "#e07b24", alinhamento: "right" };
  }
}

export function novaPagina(tipo: Pagina["tipo"]): Pagina {
  return {
    id: novoId(),
    nome: tipo === "produtos" ? "Produtos" : "Página nova",
    tipo,
    fundo: "#ffffff",
    elementos: [],
    ...(tipo === "produtos" ? { area: { x: 12, y: 28, largura: 186, altura: 252, colunas: 2, linhas: 2, espaco: 6 } } : {}),
  };
}

export function moverPagina(d: Documento, id: string, passo: -1 | 1): Documento {
  const de = d.paginas.findIndex((p) => p.id === id);
  const para = de + passo;
  if (de < 0 || para < 0 || para >= d.paginas.length) return d;
  const paginas = [...d.paginas];
  [paginas[de], paginas[para]] = [paginas[para]!, paginas[de]!];
  return { ...d, paginas };
}

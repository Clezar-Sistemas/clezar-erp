import type { components } from "@comum/api/schema";

/**
 * O formato do modelo de catálogo (ADR 0020): é o JSON que o editor grava e que o desenho lê. Medidas em milímetros numa folha
 * A4; tamanhos de letra em pontos. Mudou o formato de um jeito incompatível: suba `VERSAO_DO_FORMATO`.
 */
export const VERSAO_DO_FORMATO = 1;
export const FOLHA = { largura: 210, altura: 297 } as const;

export type TipoDeElemento = "texto" | "forma" | "imagem" | "botao" | "selos" | "tamanhos" | "indice";

/**
 * Uma cor: "#rrggbb", "" (sem cor), "empresa" (a da empresa), "destaque" (a da categoria em que a página está) ou
 * "destaque-suave" (a mesma, bem clara).
 */
export type Cor = string;

export interface Elemento {
  id: string;
  tipo: TipoDeElemento;
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** Graus, no sentido horário. */
  rotacao?: number;
  /** Cor do texto. */
  cor?: Cor;
  fundo?: Cor;
  borda?: Cor;
  /** Espessura da borda, em mm. */
  espessura?: number;
  /** Raio dos cantos, em mm. Um valor grande faz pílula ou círculo. */
  raio?: number;
  /** Texto do elemento "texto" ou "botao"; aceita campos como {produto.nome}. */
  texto?: string;
  fonte?: string;
  tamanho?: number;
  negrito?: boolean;
  italico?: boolean;
  alinhamento?: "left" | "center" | "right";
  /** Texto no meio da caixa (na vertical); sem isso, no topo. */
  centrado?: boolean;
  /** De onde vem a imagem: um arquivo enviado, a logo da empresa ou a foto do produto (só no cartão). */
  origem?: "arquivo" | "logo" | "foto";
  imagemChave?: string;
  /** "contain" mostra a imagem inteira; "cover" preenche a caixa, cortando o que sobra. */
  ajuste?: "contain" | "cover";
  /** Abre a conversa no WhatsApp da empresa, com a `mensagem` pronta. */
  link?: "whatsapp";
  mensagem?: string;
}

export interface AreaDosCartoes {
  x: number;
  y: number;
  largura: number;
  altura: number;
  colunas: number;
  linhas: number;
  espaco: number;
}

export interface Pagina {
  id: string;
  nome: string;
  /** "produtos" se repete até caberem todos, uma sequência por categoria. */
  tipo: "fixa" | "produtos";
  fundo: Cor;
  elementos: Elemento[];
  /** Só na página de produtos. */
  area?: AreaDosCartoes;
}

export interface Cartao {
  largura: number;
  altura: number;
  elementos: Elemento[];
}

export interface Documento {
  versao: number;
  /** Cores que se revezam entre as categorias. */
  destaques: string[];
  paginas: Pagina[];
  /** O cartão do produto, desenhado uma vez e ajustado ao espaço de cada célula. */
  cartao: Cartao;
}

export type DadosDoCatalogo = components["schemas"]["DadosDoCatalogoDto"];
export type EmpresaDoCatalogo = components["schemas"]["EmpresaDoCatalogoDto"];
export type SecaoDoCatalogo = components["schemas"]["SecaoDoCatalogoDto"];
export type ProdutoDoCatalogo = components["schemas"]["ProdutoDoCatalogoDto"];
export type TipoDePreco = "varejo" | "atacado";

export const FONTES = [
  { valor: "Helvetica, Arial, sans-serif", rotulo: "Helvetica" },
  { valor: "Verdana, Geneva, sans-serif", rotulo: "Verdana" },
  { valor: "'Trebuchet MS', sans-serif", rotulo: "Trebuchet" },
  { valor: "Georgia, 'Times New Roman', serif", rotulo: "Georgia" },
  { valor: "'Courier New', monospace", rotulo: "Courier" },
];

export const CAMPOS = [
  { campo: "{empresa.nome}", rotulo: "Nome da empresa" },
  { campo: "{empresa.whatsapp}", rotulo: "WhatsApp" },
  { campo: "{empresa.instagram}", rotulo: "Instagram" },
  { campo: "{empresa.endereco}", rotulo: "Endereço" },
  { campo: "{pagina}", rotulo: "Número da página" },
  { campo: "{categoria.nome}", rotulo: "Categoria" },
  { campo: "{categoria.quantidade}", rotulo: "Quantos modelos" },
  { campo: "{produto.nome}", rotulo: "Nome do produto" },
  { campo: "{produto.referencia}", rotulo: "Referência" },
  { campo: "{produto.preco}", rotulo: "Preço" },
  { campo: "{produto.tamanhos}", rotulo: "Tamanhos" },
  { campo: "{produto.colecao}", rotulo: "Coleção" },
  { campo: "{produto.composicao}", rotulo: "Composição" },
];

/** Tudo que um elemento pode precisar saber para se desenhar. */
export interface Contexto {
  empresa: EmpresaDoCatalogo;
  preco: TipoDePreco;
  pagina: number;
  /** A categoria da página (só nas de produtos). */
  secao?: SecaoDoCatalogo;
  produto?: ProdutoDoCatalogo;
  destaque: string;
  /** Endereço de cada `imagemChave` do documento. */
  imagens: Record<string, string>;
  /** Para o índice: cada categoria e a página em que começa. */
  indice: { nome: string; pagina: number; destaque: string }[];
  /** Todos os tamanhos dos produtos do catálogo. */
  tamanhos: string[];
}

export function formatarTelefone(digitos: string): string {
  const local = digitos.length > 11 && digitos.startsWith("55") ? digitos.slice(2) : digitos;
  const partes = /^(\d{2})(\d{4,5})(\d{4})$/.exec(local);
  return partes ? `(${partes[1]}) ${partes[2]}-${partes[3]}` : digitos;
}

const dinheiro = (valor: number | string) => Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Troca os campos {…} pelo valor. Campo sem valor some; chave desconhecida fica como foi escrita. */
export function preencher(texto: string, c: Contexto): string {
  const p = c.produto;
  const valores: Record<string, string> = {
    "empresa.nome": c.empresa.nome,
    "empresa.whatsapp": c.empresa.whatsapp ? formatarTelefone(c.empresa.whatsapp) : "",
    "empresa.instagram": c.empresa.instagram ? `@${c.empresa.instagram}` : "",
    "empresa.endereco": c.empresa.endereco ?? "",
    pagina: String(c.pagina),
    "categoria.nome": c.secao?.nome ?? "",
    "categoria.quantidade": c.secao ? String(c.secao.produtos.length) : "",
    "produto.nome": p?.nome ?? "",
    "produto.referencia": p?.referencia ?? "",
    "produto.preco": p ? dinheiro(c.preco === "atacado" ? p.precoAtacado : p.precoVarejo) : "",
    "produto.tamanhos": p?.tamanhos.join(" · ") ?? "",
    "produto.colecao": p?.colecao ?? "",
    "produto.composicao": p?.composicao ?? "",
  };
  return texto.replace(/\{([a-z.]+)\}/g, (inteiro, chave: string) => valores[chave] ?? inteiro);
}

/** O endereço que abre o WhatsApp da empresa com a mensagem; sem número cadastrado, não há link. */
export function linkDoWhatsapp(c: Contexto, mensagem: string): string | undefined {
  const numero = c.empresa.whatsapp;
  if (!numero) return undefined;
  const comPais = numero.length <= 11 ? `55${numero}` : numero;
  return `https://wa.me/${comPais}?text=${encodeURIComponent(preencher(mensagem, c))}`;
}

export function resolverCor(cor: Cor | undefined, c: Contexto): string | undefined {
  if (!cor) return undefined;
  if (cor === "empresa") return c.empresa.cor ?? c.destaque;
  if (cor === "destaque") return c.destaque;
  if (cor === "destaque-suave") return `color-mix(in srgb, ${c.destaque} 14%, white)`;
  return cor;
}

export function novoId(): string {
  return crypto.randomUUID().slice(0, 8);
}

/** Aceita o que veio do servidor só se tiver o formato esperado. */
export function lerDocumento(valor: unknown): Documento | null {
  const d = valor as Documento | null;
  return d && d.versao === VERSAO_DO_FORMATO && Array.isArray(d.paginas) && Array.isArray(d.destaques) && Array.isArray(d.cartao?.elementos) ? d : null;
}

import type { components } from "@comum/api/schema";

/**
 * O formato do modelo de catálogo (ADR 0020): é o JSON que o editor grava e que o desenho lê. Medidas em milímetros na folha (A4 em pé
 * quando o modelo não diz outra); tamanhos de letra em pontos. Mudou o formato de um jeito incompatível: suba `VERSAO_DO_FORMATO`.
 */
export const VERSAO_DO_FORMATO = 1;
export const FOLHA = { largura: 210, altura: 297 } as const;

export interface Papel {
  largura: number;
  altura: number;
}

export const FORMATOS_DE_FOLHA: ({ rotulo: string } & Papel)[] = [
  { rotulo: "A4 em pé", ...FOLHA },
  { rotulo: "A4 deitado", largura: 297, altura: 210 },
  { rotulo: "A5 em pé", largura: 148, altura: 210 },
  { rotulo: "Quadrado", largura: 210, altura: 210 },
  { rotulo: "Celular", largura: 108, altura: 192 },
];

/** Como o quadro de tamanhos é pintado. Sem nada, três cores que se revezam. */
export interface AparenciaDosTamanhos {
  cores?: Cor[];
  /** A palavra embaixo de cada tamanho; vazia não aparece. */
  legenda?: string;
  /** Largura mínima de cada caixa, em mm. */
  largura?: number;
  raio?: number;
  contorno?: boolean;
}

export interface AparenciaDosSelos {
  /** Sem isso, a imagem e o nome. Selo sem imagem sempre mostra o nome. */
  mostrar?: "nome" | "imagem";
  deitado?: boolean;
}

/** Uma fonte enviada pela empresa. Vai dentro do modelo, para o PDF sair igual em qualquer computador e na importação. */
export interface FontePropria {
  id: string;
  nome: string;
  /** O arquivo (TTF, OTF, WOFF ou WOFF2) em base64. */
  dados: string;
}

export type TipoDeElemento = "texto" | "forma" | "linha" | "desenho" | "imagem" | "botao" | "selos" | "tamanhos" | "indice";

/**
 * Uma cor: "#rrggbb", "" (sem cor), "empresa" (a da empresa), "destaque" (a da categoria em que a página está) ou
 * "destaque-suave" (a mesma, bem clara).
 */
export type Cor = string;

export interface GrupoDeTamanhos {
  /** Vai acima dos tamanhos; vazio não mostra nada. */
  titulo: string;
  tamanhos: string[];
}

export interface OpcoesDoIndice {
  /** Sem isso, pílulas. */
  estilo?: "pontilhado" | "linhas";
  colunas?: number;
  /** Espaço entre os itens, em mm. */
  espaco?: number;
  /** Como a categoria aparece: sem isso, o caminho todo; "ultimo", só o nome dela; "principais", uma linha por categoria de cima. */
  nomes?: "ultimo" | "principais";
  semPagina?: boolean;
  /** Em vez da cor de cada categoria, usa a `cor` e o `fundo` do elemento. */
  semCores?: boolean;
  /** Categorias (pelo caminho) que não entram, com as subcategorias delas. */
  ocultas?: string[];
  /** Itens escritos à mão. Entram antes das categorias, ou depois com `escritosDepois`. */
  escritos?: ItemEscrito[];
  escritosDepois?: boolean;
  /** Só os itens escritos, sem a lista automática. */
  semCategorias?: boolean;
}

/**
 * Um item escrito no índice. Aponta uma página do modelo (que acompanha a numeração do PDF) ou um número de página; sem
 * nenhum dos dois é só um texto, como um subtítulo.
 */
export interface ItemEscrito {
  texto: string;
  paginaId?: string;
  pagina?: number;
}

/** Cada folha do catálogo, na ordem: de que página do modelo veio e como chegar até ela. */
export interface DestinoDaFolha {
  paginaId: string;
  ancora: string;
  destaque: string;
}

/** Uma categoria do catálogo e a página em que começa. */
export interface ItemDoIndice {
  nome: string;
  pagina: number;
  destaque: string;
  /** Destino do link no PDF. */
  ancora: string;
}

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
  /**
   * Para onde o elemento leva: o WhatsApp da empresa (com a `mensagem` pronta), o Instagram dela, um endereço (`linkUrl`) ou uma
   * página do modelo (`linkPaginaId`). Botão sem isso é WhatsApp.
   */
  link?: "whatsapp" | "instagram" | "site" | "pagina";
  mensagem?: string;
  linkUrl?: string;
  linkPaginaId?: string;
  /*
   * Daqui para baixo tudo é opcional e entrou depois da primeira versão: modelo antigo, sem nada disso, desenha igual. Por isso
   * a versão do formato continua a mesma.
   */
  /** 0 (invisível) a 1. */
  opacidade?: number;
  sublinhado?: boolean;
  /** Altura da linha, em vezes o tamanho da letra. */
  entrelinha?: number;
  /** Espaço entre as letras, em pt. */
  espacamento?: number;
  /** Só na "forma": o desenho dela. Sem isso é o retângulo (que com `raio` grande vira pílula ou círculo). */
  forma?: "elipse" | "poligono" | "estrela";
  /** Lados do polígono ou pontas da estrela. */
  lados?: number;
  tracejado?: boolean;
  /** Só na "linha": o que aparece em cada ponta. */
  pontaInicial?: "seta";
  pontaFinal?: "seta";
  /** Só no "desenho": os pontos dentro da caixa, de 0 a 1, para acompanharem o tamanho dela. */
  pontos?: [number, number][];
  fechado?: boolean;
  /** Passa uma curva suave pelos pontos. */
  curvo?: boolean;
  /** Que parte da imagem fica à vista quando ela é cortada, em % (50 e 50 é o meio). */
  foco?: { x: number; y: number };
  /** Redimensionar pelos cantos não deforma. */
  travarProporcao?: boolean;
  /** Nome dado à camada. */
  nome?: string;
  /** Não aparece na folha nem no PDF. */
  oculto?: boolean;
  /** Não se move nem se apaga pela prancheta. */
  bloqueado?: boolean;
  /** Elementos com o mesmo grupo se selecionam e se movem juntos. */
  grupo?: string;
  grupoNome?: string;
  /** Só no "tamanhos": os grupos escolhidos. Sem isso, os tamanhos dos produtos (na página de uma categoria, os dela). */
  grupos?: GrupoDeTamanhos[];
  /** Só no "indice". */
  indice?: OpcoesDoIndice;
  /** Só no "tamanhos": a aparência das caixas. */
  quadro?: AparenciaDosTamanhos;
  /** Só nos "selos". */
  selo?: AparenciaDosSelos;
  /** Texto com {produto.tamanhos}: o que fazer com os tamanhos sem estoque. Sem isso, saem como os outros. */
  semEstoque?: "riscar" | "esconder";
  /** Imagem com origem "foto": qual foto do produto (1 é a principal). Produto sem essa foto não mostra o elemento. */
  numeroDaFoto?: number;
  /** Só na página de produtos: desenhado por cima dos cartões (o padrão é por baixo). */
  sobreCartoes?: boolean;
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
  /**
   * Só na página fixa: entra antes dos produtos desta categoria (o caminho, como "Infantil › Pantufas") e fica de fora quando
   * ela não está no catálogo. Sem isso, a página sai na ordem do modelo.
   */
  antesDaCategoria?: string;
}

/** A área dos cartões de uma página de produtos nova. */
export const AREA_PADRAO: AreaDosCartoes = { x: 12, y: 28, largura: 186, altura: 252, colunas: 2, linhas: 2, espaco: 6 };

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
  /** O tamanho de todas as páginas, em mm; sem isso, A4 em pé. */
  folha?: Papel;
  /** Cor fixa de uma categoria (pelo caminho), que vale também para as subcategorias dela. */
  coresPorCategoria?: Record<string, string>;
  fontes?: FontePropria[];
}

export const papelDe = (documento: Documento): Papel => documento.folha ?? FOLHA;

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
  { valor: "'Times New Roman', Times, serif", rotulo: "Times" },
  { valor: "Palatino, 'Palatino Linotype', serif", rotulo: "Palatino" },
  { valor: "Tahoma, Geneva, sans-serif", rotulo: "Tahoma" },
  { valor: "'Arial Black', Arial, sans-serif", rotulo: "Arial Black" },
  { valor: "Impact, 'Arial Black', sans-serif", rotulo: "Impact" },
  { valor: "'Comic Sans MS', 'Comic Sans', cursive", rotulo: "Comic Sans" },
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
  indice: ItemDoIndice[];
  folhas: DestinoDaFolha[];
  /** Todos os tamanhos dos produtos do catálogo. */
  tamanhos: string[];
  papel: Papel;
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

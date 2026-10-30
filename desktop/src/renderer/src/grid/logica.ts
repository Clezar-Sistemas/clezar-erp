import type { ReactNode } from "react";

export interface ColunaGrid<T> {
  id: string;
  titulo: string;
  celula: (linha: T) => ReactNode;
  ordenavel?: boolean;
  filtro?:
    | { tipo: "texto" }
    | { tipo: "selecao"; opcoes: { valor: string; rotulo: string }[] }
    /** Intervalo de datas, enviado ao servidor como "de..ate" (AAAA-MM-DD; qualquer ponta pode ficar vazia). */
    | { tipo: "periodo" }
    /** Botões de alternar (ex.: "atrasadas", "próximas do prazo"): clicar escolhe o valor, clicar de novo limpa. */
    | { tipo: "alternancia"; opcoes: { valor: string; rotulo: string; tom?: "alerta" | "perigo" }[] };
  /** Visível na primeira vez; o usuário pode mudar e salvar em uma visão. */
  visivelPadrao?: boolean;
  alinharDireita?: boolean;
}

export type Direcao = "asc" | "desc";

/** Uma coluna da ordenação. A lista vai da mais para a menos importante (a segunda só desempata a primeira...). */
export interface OrdemDaColuna {
  coluna: string;
  direcao: Direcao;
}

/** Quantas colunas o servidor aceita na ordenação (ParametrosDeListagem.MaximoDeOrdenacoes). */
export const MAXIMO_DE_ORDENACOES = 4;

/** O que o servidor recebe. A página é de 1 em diante. */
export interface ParamsGrid {
  busca: string;
  filtros: Record<string, string>;
  ordenar: OrdemDaColuna[];
  pagina: number;
  tamanho: number;
}

export interface PaginaGrid<T> {
  itens: T[];
  total: number;
}

/** O que uma visão salva: tudo que é preferência de exibição, menos a página e a busca. */
export interface ConfigGrid {
  ordemColunas: string[];
  ocultas: string[];
  ordenar: OrdemDaColuna[];
  filtros: Record<string, string>;
  tamanho: number;
}

export interface Visao {
  nome: string;
  config: ConfigGrid;
}

export const TAMANHOS_DE_PAGINA = [10, 25, 50];

export function paramsIniciais(config?: Partial<ConfigGrid>): ParamsGrid {
  return { busca: "", filtros: config?.filtros ?? {}, ordenar: normalizarOrdem(config?.ordenar), pagina: 1, tamanho: config?.tamanho ?? 25 };
}

export function configInicial<T>(colunas: ColunaGrid<T>[]): ConfigGrid {
  return {
    ordemColunas: colunas.map((c) => c.id),
    ocultas: colunas.filter((c) => c.visivelPadrao === false).map((c) => c.id),
    ordenar: [],
    filtros: {},
    tamanho: 25,
  };
}

export function alterarBusca(params: ParamsGrid, busca: string): ParamsGrid {
  return busca === params.busca ? params : { ...params, busca, pagina: 1 };
}

/**
 * Visões salvas por versões antigas guardavam uma ordem só (um objeto, ou nulo); hoje é uma lista.
 * Aceita os dois formatos e descarta o que não for uma coluna com direção válida.
 */
export function normalizarOrdem(valor: unknown): OrdemDaColuna[] {
  const lista = Array.isArray(valor) ? valor : valor ? [valor] : [];
  return lista
    .filter((o): o is OrdemDaColuna => typeof o?.coluna === "string" && (o.direcao === "asc" || o.direcao === "desc"))
    .slice(0, MAXIMO_DE_ORDENACOES)
    .map((o) => ({ coluna: o.coluna, direcao: o.direcao }));
}

/**
 * Clique no cabeçalho de uma coluna.
 * - Sem Shift, ordena só por ela: 1º clique crescente, 2º clique inverte (decrescente), 3º tira a ordenação.
 *   Se havia outras colunas na ordenação, o primeiro clique troca tudo por esta.
 * - Com Shift (`acrescentar`), soma a coluna às que já estão (a nova é a menos importante) e, nas seguintes,
 *   inverte e depois remove só ela, mantendo as outras. O limite é `MAXIMO_DE_ORDENACOES`.
 */
export function alternarOrdenacao(params: ParamsGrid, coluna: string, acrescentar = false): ParamsGrid {
  const atual = params.ordenar;
  const indice = atual.findIndex((o) => o.coluna === coluna);
  let ordenar: OrdemDaColuna[];

  if (!acrescentar) {
    if (atual.length === 1 && indice === 0) ordenar = atual[0]!.direcao === "asc" ? [{ coluna, direcao: "desc" }] : [];
    else ordenar = [{ coluna, direcao: "asc" }];
  } else if (indice < 0) {
    ordenar = atual.length >= MAXIMO_DE_ORDENACOES ? atual : [...atual, { coluna, direcao: "asc" }];
  } else if (atual[indice]!.direcao === "asc") {
    ordenar = atual.map((o, i) => (i === indice ? { coluna, direcao: "desc" as const } : o));
  } else {
    ordenar = atual.filter((_, i) => i !== indice);
  }
  return { ...params, ordenar, pagina: 1 };
}

export function definirFiltro(params: ParamsGrid, coluna: string, valor: string): ParamsGrid {
  const filtros = { ...params.filtros };
  if (valor.trim() === "") delete filtros[coluna];
  else filtros[coluna] = valor;
  return { ...params, filtros, pagina: 1 };
}

/** Volta aos filtros de partida da grid (por padrão, nenhum). */
export function limparFiltros(params: ParamsGrid, padrao: Record<string, string> = {}): ParamsGrid {
  return { ...params, busca: "", filtros: { ...padrao }, pagina: 1 };
}

function mesmosFiltros(a: Record<string, string>, b: Record<string, string>): boolean {
  const chavesA = Object.keys(a);
  return chavesA.length === Object.keys(b).length && chavesA.every((k) => a[k] === b[k]);
}

/** Há busca ou filtro além dos de partida? Filtro de partida (ex.: só ativos) não conta como escolha do usuário. */
export function temFiltroAtivo(params: ParamsGrid, padrao: Record<string, string> = {}): boolean {
  return params.busca.trim() !== "" || !mesmosFiltros(params.filtros, padrao);
}

export function totalDePaginas(total: number, tamanho: number): number {
  return Math.max(1, Math.ceil(total / tamanho));
}

export function irParaPagina(params: ParamsGrid, pagina: number, total: number): ParamsGrid {
  const limite = totalDePaginas(total, params.tamanho);
  return { ...params, pagina: Math.min(Math.max(1, pagina), limite) };
}

export function mudarTamanho(params: ParamsGrid, tamanho: number): ParamsGrid {
  return { ...params, tamanho, pagina: 1 };
}

/** Colunas na ordem escolhida e sem as ocultas. Colunas novas (não conhecidas pela config salva) vão ao final. */
export function colunasVisiveis<T>(colunas: ColunaGrid<T>[], config: ConfigGrid): ColunaGrid<T>[] {
  const porId = new Map(colunas.map((c) => [c.id, c]));
  const ordem = [...config.ordemColunas.filter((id) => porId.has(id)), ...colunas.map((c) => c.id).filter((id) => !config.ordemColunas.includes(id))];
  return ordem.filter((id) => !config.ocultas.includes(id)).map((id) => porId.get(id)!);
}

export function ordemCompleta<T>(colunas: ColunaGrid<T>[], config: ConfigGrid): string[] {
  const ids = colunas.map((c) => c.id);
  return [...config.ordemColunas.filter((id) => ids.includes(id)), ...ids.filter((id) => !config.ordemColunas.includes(id))];
}

export function moverColuna(ordem: string[], id: string, delta: -1 | 1): string[] {
  const i = ordem.indexOf(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ordem.length) return ordem;
  const nova = [...ordem];
  [nova[i], nova[j]] = [nova[j]!, nova[i]!];
  return nova;
}

/** Oculta ou mostra uma coluna, mas nunca deixa a grid sem nenhuma coluna visível. */
export function alternarColuna(ocultas: string[], id: string, todas: string[]): string[] {
  if (ocultas.includes(id)) return ocultas.filter((o) => o !== id);
  return todas.length - ocultas.length <= 1 ? ocultas : [...ocultas, id];
}

export function salvarVisao(visoes: Visao[], nome: string, config: ConfigGrid): Visao[] {
  const limpo = nome.trim();
  if (!limpo) return visoes;
  return [...visoes.filter((v) => v.nome.toLowerCase() !== limpo.toLowerCase()), { nome: limpo, config }].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export function removerVisao(visoes: Visao[], nome: string): Visao[] {
  return visoes.filter((v) => v.nome !== nome);
}

const prefixo = (chave: string) => `clezar.grid.${chave}.visoes`;

export function lerVisoes(chave: string): Visao[] {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(prefixo(chave)) ?? "[]");
    return Array.isArray(dados)
      ? (dados as Visao[])
          .filter((v) => typeof v?.nome === "string" && typeof v?.config === "object")
          .map((v) => ({ ...v, config: { ...v.config, ordenar: normalizarOrdem(v.config.ordenar) } }))
      : [];
  } catch {
    return [];
  }
}

export function gravarVisoes(chave: string, visoes: Visao[]): void {
  try {
    localStorage.setItem(prefixo(chave), JSON.stringify(visoes));
  } catch {
    // sem armazenamento: as visões valem só enquanto o app estiver aberto
  }
}

/** Valor do filtro de período: "2026-10-01..2026-10-31". Sem nenhuma ponta, vira "" (filtro removido). */
export function valorDePeriodo(de: string, ate: string): string {
  return de || ate ? `${de}..${ate}` : "";
}

export function periodoDe(valor: string): { de: string; ate: string } {
  const [de = "", ate = ""] = valor.split("..");
  return { de, ate };
}

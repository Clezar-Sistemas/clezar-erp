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

/** O que o servidor recebe. A página é de 1 em diante. */
export interface ParamsGrid {
  busca: string;
  filtros: Record<string, string>;
  ordenar: { coluna: string; direcao: Direcao } | null;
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
  ordenar: ParamsGrid["ordenar"];
  filtros: Record<string, string>;
  tamanho: number;
}

export interface Visao {
  nome: string;
  config: ConfigGrid;
}

export const TAMANHOS_DE_PAGINA = [10, 25, 50];

export function paramsIniciais(config?: Partial<ConfigGrid>): ParamsGrid {
  return { busca: "", filtros: config?.filtros ?? {}, ordenar: config?.ordenar ?? null, pagina: 1, tamanho: config?.tamanho ?? 25 };
}

export function configInicial<T>(colunas: ColunaGrid<T>[]): ConfigGrid {
  return {
    ordemColunas: colunas.map((c) => c.id),
    ocultas: colunas.filter((c) => c.visivelPadrao === false).map((c) => c.id),
    ordenar: null,
    filtros: {},
    tamanho: 25,
  };
}

export function alterarBusca(params: ParamsGrid, busca: string): ParamsGrid {
  return busca === params.busca ? params : { ...params, busca, pagina: 1 };
}

/** Clique no cabeçalho: sem ordem → crescente → decrescente → sem ordem. */
export function alternarOrdenacao(params: ParamsGrid, coluna: string): ParamsGrid {
  const atual = params.ordenar;
  const ordenar: ParamsGrid["ordenar"] =
    atual?.coluna !== coluna ? { coluna, direcao: "asc" } : atual.direcao === "asc" ? { coluna, direcao: "desc" } : null;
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
    return Array.isArray(dados) ? (dados as Visao[]).filter((v) => typeof v?.nome === "string" && typeof v?.config === "object") : [];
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

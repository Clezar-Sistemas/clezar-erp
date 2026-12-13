import type { ColunaDaImportacao, LinhaDaImportacao, OpcoesDaImportacao, Problema } from "./api";

/** O limite de linhas de produto por planilha (o mesmo do servidor). */
export const MAXIMO_DE_LINHAS = 2000;

/** O tamanho máximo do arquivo (o mesmo do servidor). */
export const MAXIMO_DE_BYTES = 5 * 1024 * 1024;

const TIPOS: Record<string, string> = { texto: "Texto", inteiro: "Número inteiro", decimal: "Número decimal", sim_nao: "Sim/não" };

export const nomeDoTipo = (tipo: string) => TIPOS[tipo] ?? tipo;

/** Uma coluna concreta da planilha: a fixa, ou uma por tamanho ("estoque_gg"). */
export interface ColunaDaPlanilha extends ColunaDaImportacao {
  id: string;
  titulo: string;
}

const fixa = (c: ColunaDaImportacao): ColunaDaPlanilha => ({ ...c, id: c.nome, titulo: c.rotulo });
const doTamanho = (c: ColunaDaImportacao, tamanho: string): ColunaDaPlanilha => ({ ...c, id: `${c.nome}_${tamanho}`, titulo: `${c.rotulo} ${tamanho.toUpperCase()}` });

/** O cabeçalho do modelo: as colunas fixas e, para cada campo por tamanho, uma por tamanho das grades. */
export function colunasDoModelo(opcoes: OpcoesDaImportacao): ColunaDaPlanilha[] {
  return [...opcoes.colunas.filter((c) => !c.porTamanho).map(fixa), ...opcoes.colunas.filter((c) => c.porTamanho).flatMap((c) => opcoes.tamanhos.map((t) => doTamanho(c, t)))];
}

/** As colunas da revisão: todas as fixas (dá para preencher o que a planilha não trouxe) e as por tamanho que vieram nas linhas. */
export function colunasDasLinhas(colunas: ColunaDaImportacao[], linhas: LinhaDaImportacao[]): ColunaDaPlanilha[] {
  const cabecalhos = [...new Set(linhas.flatMap((l) => Object.keys(l.valores ?? {})))];
  return [
    ...colunas.filter((c) => !c.porTamanho).map(fixa),
    ...colunas.filter((c) => c.porTamanho).flatMap((c) => cabecalhos.filter((h) => h.startsWith(`${c.nome}_`)).map((h) => doTamanho(c, h.slice(c.nome.length + 1)))),
  ];
}

export const valorDa = (linha: LinhaDaImportacao, coluna: string): string => linha.valores?.[coluna] ?? "";

export const comValor = (linha: LinhaDaImportacao, coluna: string, valor: string): LinhaDaImportacao => ({ ...linha, valores: { ...linha.valores, [coluna]: valor } });

/** Como o servidor compara nomes: sem diferenciar maiúsculas nem os espaços em volta de ">" (subcategoria). */
const chave = (nome: string) => nome.trim().replace(/\s*[>›]\s*/g, ">").toLowerCase();

/** Troca um nome em todas as linhas que o citam. Numa coluna de vários nomes (separados por ";"), troca só o citado. */
export function substituirValor(linhas: LinhaDaImportacao[], coluna: Pick<ColunaDaImportacao, "nome" | "varios">, de: string, para: string): LinhaDaImportacao[] {
  const procurado = chave(de);
  return linhas.map((linha) => {
    const atual = valorDa(linha, coluna.nome);
    const partes = coluna.varios ? atual.split(";").map((p) => p.trim()) : [atual];
    if (!partes.some((p) => chave(p) === procurado)) return linha;
    return comValor(linha, coluna.nome, partes.map((p) => (chave(p) === procurado ? para : p)).join("; "));
  });
}

export function porLinha(problemas: Problema[]): Map<number, Problema[]> {
  const mapa = new Map<number, Problema[]>();
  for (const p of problemas) mapa.set(Number(p.linha), [...(mapa.get(Number(p.linha)) ?? []), p]);
  return mapa;
}

/** As linhas de volta a uma planilha (com o cabeçalho), para baixar o que foi corrigido na tela. */
export function linhasEmPlanilha(colunas: ColunaDaImportacao[], linhas: LinhaDaImportacao[]): string[][] {
  const ids = colunasDasLinhas(colunas, linhas).map((c) => c.id);
  return [ids, ...linhas.map((l) => ids.map((id) => valorDa(l, id)))];
}

export { paraBase64 } from "@/shared/lib/base64";

/** Uma linha em branco é só o lugar de digitar: não é conferida nem gravada. */
export const preenchida = (linha: LinhaDaImportacao): boolean => Object.values(linha.valores ?? {}).some((v) => v.trim() !== "");

export const linhaVazia = (linha: number): LinhaDaImportacao => ({ linha, valores: {} });

/** O número de uma linha nova: é o que liga a linha aos erros do servidor e às fotos (na tela aparece a posição dela). */
export const proximoNumero = (linhas: LinhaDaImportacao[]) => linhas.reduce((maior, l) => Math.max(maior, Number(l.linha)), 0) + 1;

/** Os tamanhos de uma linha: os da grade escolhida e os que a planilha trouxe fora dela (para o erro ter onde aparecer). */
export function tamanhosDaLinha(linha: LinhaDaImportacao, opcoes: OpcoesDaImportacao | null): { chave: string; nome: string }[] {
  const grade = opcoes?.grades.find((g) => g.nome.toLowerCase() === valorDa(linha, "grade").trim().toLowerCase());
  const tamanhos = grade ? grade.chaves.map((chave, i) => ({ chave, nome: grade.tamanhos[i]! })) : [];
  for (const [cabecalho, valor] of Object.entries(linha.valores ?? {})) {
    const coluna = opcoes?.colunas.find((c) => c.porTamanho && cabecalho.startsWith(`${c.nome}_`));
    if (!coluna || !valor.trim()) continue;
    const chave = cabecalho.slice(coluna.nome.length + 1);
    if (!tamanhos.some((t) => t.chave === chave)) tamanhos.push({ chave, nome: chave.toUpperCase() });
  }
  return tamanhos;
}

/** A coluna por tamanho de um cabeçalho como "estoque_gg". */
export const ehDeTamanho = (cabecalho: string, opcoes: OpcoesDaImportacao | null) => (opcoes?.colunas ?? []).some((c) => c.porTamanho && cabecalho.startsWith(`${c.nome}_`));

/** O que se copia do Excel: linhas separadas por quebra e colunas por tabulação. Nulo quando é um texto de uma célula só. */
export function lerColagem(texto: string): string[][] | null {
  const linhas = texto.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((l) => l.split("\t"));
  return linhas.length > 1 || linhas[0]!.length > 1 ? linhas : null;
}

/** Espalha o colado a partir de uma célula, para a direita e para baixo, criando as linhas que faltarem. */
export function colar(linhas: LinhaDaImportacao[], inicio: number, colunas: string[], coluna: string, dados: string[][]): LinhaDaImportacao[] {
  const novas = [...linhas];
  const primeira = novas.findIndex((l) => Number(l.linha) === inicio);
  const desde = colunas.indexOf(coluna);
  if (primeira < 0 || desde < 0) return linhas;
  dados.slice(0, MAXIMO_DE_LINHAS - primeira).forEach((celulas, i) => {
    let linha = novas[primeira + i] ?? linhaVazia(proximoNumero(novas));
    celulas.forEach((valor, j) => {
      const destino = colunas[desde + j];
      if (destino) linha = comValor(linha, destino, valor.trim());
    });
    novas[primeira + i] = linha;
  });
  return novas;
}

/** As colunas obrigatórias que a linha ainda não tem. */
export const faltamNa = (linha: LinhaDaImportacao, colunas: ColunaDaImportacao[]) => colunas.filter((c) => c.obrigatoria && !c.porTamanho && !valorDa(linha, c.nome).trim());

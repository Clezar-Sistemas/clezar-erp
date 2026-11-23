import type { ErroDaImportacao } from "./api";

/** O limite de linhas de produto por planilha (o mesmo do servidor). */
export const MAXIMO_DE_LINHAS = 2000;

/** O tamanho máximo do arquivo (o mesmo do servidor). */
export const MAXIMO_DE_BYTES = 5 * 1024 * 1024;

/** O texto de um campo de CSV: entre aspas se tem separador, aspas ou quebra de linha. */
function campo(texto: string): string {
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**
 * A planilha-modelo (CSV com ponto e vírgula, que o Excel em português abre direto): o cabeçalho, com uma coluna de estoque por tamanho, e
 * uma linha de exemplo. O BOM faz o Excel ler o UTF-8 com acentos.
 */
export function modeloDeImportacao(tamanhos: string[] = ["P", "M", "G"]): string {
  const colunas = ["referencia", "nome", "marca", "categoria", "colecao", "composicao", "fechado", "grade", "preco_varejo", "preco_atacado", "custo", ...tamanhos.map((t) => `estoque_${t.toLowerCase()}`)];
  const exemplo = ["PJ-001", "Pijama Longo Listrado", "Minha Marca", "Pijamas", "Inverno 2027", "100% algodão", "não", "Adulto", "89,90", "69,90", "35,50", ...tamanhos.map((_, i) => String(5 - i > 0 ? 5 - i : 1))];
  return `﻿${colunas.join(";")}\n${exemplo.map(campo).join(";")}\n`;
}

/** O relatório de erros para baixar: uma linha por problema, com a linha da planilha, a coluna e o motivo. */
export function relatorioDeErrosEmCsv(erros: Pick<ErroDaImportacao, "linha" | "coluna" | "mensagem">[]): string {
  const linhas = erros.map((e) => [Number(e.linha) > 0 ? String(Number(e.linha)) : "arquivo", e.coluna ?? "", e.mensagem].map(campo).join(";"));
  return `﻿linha;coluna;problema\n${linhas.join("\n")}\n`;
}

/** Os bytes do arquivo em base64, sem estourar a pilha com arquivos grandes. */
export function paraBase64(bytes: Uint8Array): string {
  let texto = "";
  const passo = 0x8000;
  for (let i = 0; i < bytes.length; i += passo) texto += String.fromCharCode(...bytes.subarray(i, i + passo));
  return btoa(texto);
}

/** Quantas linhas têm problema (um erro de arquivo, de linha zero, não conta como linha). */
export function linhasComErro(erros: Pick<ErroDaImportacao, "linha">[]): number {
  return new Set(erros.filter((e) => Number(e.linha) > 0).map((e) => Number(e.linha))).size;
}

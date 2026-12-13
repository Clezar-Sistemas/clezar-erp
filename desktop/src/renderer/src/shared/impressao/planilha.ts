import type { DocumentoImpresso } from "./documento";

/** O documento em linhas de planilha: título, campos, itens e totais. */
export function linhasDoDocumento(d: DocumentoImpresso): string[][] {
  return [
    [d.titulo],
    ...d.campos.map(([rotulo, valor]) => [rotulo, valor]),
    [],
    d.colunas.map((c) => c.titulo),
    ...d.linhas,
    ...(d.totais.length > 0 ? [[], ...d.totais.map(([rotulo, valor]) => [rotulo, valor])] : []),
    ...(d.observacao ? [[], ["Observação", d.observacao]] : []),
  ];
}

export const escapar = (texto: string) =>
  texto
    // Caracteres de controle não cabem em XML e fariam o Excel recusar o arquivo.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Dinheiro ("R$ 1.234,56") ou inteiro sem zero à esquerda vira número, para somar na planilha; o resto fica texto. */
export function comoNumero(texto: string): { valor: number; moeda: boolean } | null {
  const limpo = texto.replace(/\s/g, "");
  const moeda = /^(-?)R\$(-?)(\d{1,3}(?:\.\d{3})*),(\d{2})$/.exec(limpo);
  if (moeda) return { valor: Number(`${moeda[1] || moeda[2]}${moeda[3]!.replace(/\./g, "")}.${moeda[4]}`), moeda: true };
  return /^-?(0|[1-9]\d{0,8})$/.test(limpo) ? { valor: Number(limpo), moeda: false } : null;
}

export const coluna = (i: number): string => (i < 26 ? "" : coluna(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

function celula(texto: string, c: number, l: number): string {
  const r = `${coluna(c)}${l + 1}`;
  const numero = comoNumero(texto);
  if (numero) return `<c r="${r}"${numero.moeda ? ' s="1"' : ""}><v>${numero.valor}</v></c>`;
  return `<c r="${r}" t="inlineStr"><is><t xml:space="preserve">${escapar(texto)}</t></is></c>`;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const RELACOES = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PRINCIPAL = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml";

function partes(linhas: string[][]): [string, string][] {
  const dados = linhas.map((linha, l) => `<row r="${l + 1}">${linha.map((v, c) => celula(v, c, l)).join("")}</row>`).join("");
  return [
    ["[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TIPO}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/></Types>`],
    ["_rels/.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELACOES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${XML}<workbook xmlns="${PRINCIPAL}" xmlns:r="${RELACOES}"><sheets><sheet name="Planilha" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELACOES}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${RELACOES}/styles" Target="styles.xml"/></Relationships>`],
    // O estilo 1 é o formato de dinheiro (#,##0.00).
    ["xl/styles.xml", `${XML}<styleSheet xmlns="${PRINCIPAL}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${XML}<worksheet xmlns="${PRINCIPAL}"><cols><col min="1" max="1" width="40" customWidth="1"/><col min="2" max="12" width="16" customWidth="1"/></cols><sheetData>${dados}</sheetData></worksheet>`],
  ];
}

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(dados: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of dados) c = TABELA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Um .xlsx é um zip de XML. Sem compressão, o zip se escreve em poucas linhas e dispensa uma biblioteca. */
export function montarXlsx(linhas: string[][]): Uint8Array<ArrayBuffer> {
  return zipar(partes(linhas));
}

/** Empacota as partes de um .xlsx (caminho e XML de cada uma), para quem monta uma pasta de trabalho própria. */
export function zipar(arquivos: [string, string][]): Uint8Array<ArrayBuffer> {
  const texto = new TextEncoder();
  const pedacos: number[] = [];
  const diretorio: number[] = [];
  const u16 = (v: number) => [v & 0xff, (v >>> 8) & 0xff];
  const u32 = (v: number) => [...u16(v & 0xffff), ...u16(v >>> 16)];
  const juntar = (destino: number[], bytes: ArrayLike<number>) => {
    for (let i = 0; i < bytes.length; i++) destino.push(bytes[i]!);
  };

  for (const [nome, conteudo] of arquivos) {
    const caminho = texto.encode(nome);
    const dados = texto.encode(conteudo);
    // Versão, marcas (nomes em UTF-8), sem compressão, hora e data, CRC e tamanhos.
    const comum = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc32(dados)), ...u32(dados.length), ...u32(dados.length), ...u16(caminho.length), ...u16(0)];
    const inicio = pedacos.length;
    juntar(pedacos, [...u32(0x04034b50), ...comum]);
    juntar(pedacos, caminho);
    juntar(pedacos, dados);
    juntar(diretorio, [...u32(0x02014b50), ...u16(20), ...comum, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(inicio)]);
    juntar(diretorio, caminho);
  }

  const inicioDoDiretorio = pedacos.length;
  juntar(pedacos, diretorio);
  juntar(pedacos, [...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(arquivos.length), ...u16(arquivos.length), ...u32(diretorio.length), ...u32(inicioDoDiretorio), ...u16(0)]);
  return new Uint8Array(pedacos);
}

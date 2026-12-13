import { coluna, escapar, zipar } from "@/shared/impressao/planilha";
import type { OpcoesDaImportacao } from "./api";
import { colunasDoModelo, MAXIMO_DE_LINHAS, nomeDoTipo } from "./valores";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const RELACOES = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PRINCIPAL = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/** Estilos das células: 1 é o cabeçalho (negrito) e 2 é texto puro, para o Excel não comer o zero à esquerda da referência. */
const ESTILOS = `${XML}<styleSheet xmlns="${PRINCIPAL}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="49" applyNumberFormat="1"/></cellXfs></styleSheet>`;

const dados = (linhas: string[][]) =>
  `<sheetData>${linhas.map((l, i) => `<row r="${i + 1}">${l.map((v, c) => `<c r="${coluna(c)}${i + 1}" t="inlineStr"${i === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${escapar(v)}</t></is></c>`).join("")}</row>`).join("")}</sheetData>`;

/** `estiloDaPrimeira` formata a primeira coluna inteira, inclusive as células ainda vazias. */
const larguras = (valores: number[], estiloDaPrimeira?: number) =>
  `<cols>${valores.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${i === 0 && estiloDaPrimeira ? ` style="${estiloDaPrimeira}"` : ""}/>`).join("")}</cols>`;

/**
 * O modelo em Excel: a aba de produtos (só o cabeçalho, com as colunas que o servidor aceita e listas para escolher o que já está
 * cadastrado), a aba de instruções e a aba das listas.
 */
export function montarModelo(opcoes: OpcoesDaImportacao): Uint8Array<ArrayBuffer> {
  const colunas = colunasDoModelo(opcoes);
  const cabecalho = colunas.map((c) => c.id);

  // Uma coluna da aba Listas por cadastro ou sim/não. Só barra o que está fora da lista quando não dá para criar nem escrever vários.
  const listas = colunas.flatMap((c) => {
    if (c.tipo === "sim_nao") return [{ id: c.id, valores: ["sim", "não"], estrita: true }];
    return c.cadastro ? [{ id: c.id, valores: opcoes.cadastros[c.id] ?? [], estrita: !c.criavel && !c.varios }] : [];
  });
  const validacoes = listas.flatMap((lista, i) => {
    if (lista.valores.length === 0) return [];
    const alvo = coluna(cabecalho.indexOf(lista.id));
    return [`<dataValidation type="list" allowBlank="1" showErrorMessage="${lista.estrita ? 1 : 0}" sqref="${alvo}2:${alvo}${MAXIMO_DE_LINHAS + 1}"><formula1>Listas!$${coluna(i)}$2:$${coluna(i)}$${lista.valores.length + 1}</formula1></dataValidation>`];
  });
  const maiorLista = Math.max(0, ...listas.map((l) => l.valores.length));
  const tabelaDeListas = [listas.map((l) => l.id), ...Array.from({ length: maiorLista }, (_, i) => listas.map((l) => l.valores[i] ?? ""))];

  const instrucoes = [
    ["Coluna", "Obrigatória", "Tipo", "Regra"],
    ...opcoes.colunas.map((c) => [c.porTamanho ? `${c.nome}_<tamanho>` : c.nome, c.obrigatoria ? "sim" : "não", nomeDoTipo(c.tipo), c.regra]),
    [],
    ["Grade", "Tamanhos"],
    ...opcoes.grades.map((g) => [g.nome, g.tamanhos.join(", ")]),
  ];

  const aba = (corpo: string) => `${XML}<worksheet xmlns="${PRINCIPAL}">${corpo}</worksheet>`;
  const nomes = ["Produtos", "Instruções", "Listas"];
  return zipar([
    ["[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/>${nomes.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TIPO}.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/></Types>`],
    ["_rels/.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELACOES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${XML}<workbook xmlns="${PRINCIPAL}" xmlns:r="${RELACOES}"><sheets>${nomes.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nomes.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${RELACOES}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${nomes.length + 1}" Type="${RELACOES}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", ESTILOS],
    // O importador lê a primeira aba: a dos produtos tem de ser a sheet1.
    ["xl/worksheets/sheet1.xml", aba(`<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${larguras(cabecalho.map(() => 16), 2)}${dados([cabecalho])}${validacoes.length > 0 ? `<dataValidations count="${validacoes.length}">${validacoes.join("")}</dataValidations>` : ""}`)],
    ["xl/worksheets/sheet2.xml", aba(`${larguras([26, 14, 18, 100])}${dados(instrucoes)}`)],
    ["xl/worksheets/sheet3.xml", aba(`${larguras(listas.map(() => 24))}${dados(tabelaDeListas)}`)],
  ]);
}

import type { DocumentoImpresso } from "./documento";

/** Os documentos que se imprimem; cada um tem os seus espelhos. Um documento novo entra aqui e na validação do servidor. */
export const TIPOS_DE_DOCUMENTO = [
  { valor: "venda", rotulo: "Venda" },
  { valor: "encomenda", rotulo: "Encomenda" },
  { valor: "ficha", rotulo: "Ficha" },
  { valor: "relatorio", rotulo: "Relatórios" },
] as const;

export type TipoDeDocumento = (typeof TIPOS_DE_DOCUMENTO)[number]["valor"];

export const PAPEIS = [
  { valor: "a4", rotulo: "A4", largura: 210, altura: 297 },
  { valor: "a5", rotulo: "A5", largura: 148, altura: 210 },
  { valor: "80mm", rotulo: "Bobina 80 mm", largura: 80, altura: null },
  { valor: "58mm", rotulo: "Bobina 58 mm", largura: 58, altura: null },
] as const;

export type Papel = (typeof PAPEIS)[number]["valor"];

export interface ConfigDoEspelho {
  papel: Papel;
  paisagem: boolean;
  /** Em milímetros. */
  margem: number;
  /** Em pontos. */
  letra: number;
  vias: number;
  /** Substitui o título do documento. */
  titulo: string;
  /** Linhas da empresa abaixo do nome (endereço, telefone...). */
  cabecalho: string;
  /** Acrescentado ao rodapé do documento (o aviso de que não é documento fiscal continua). */
  rodape: string;
  mostrarEmpresa: boolean;
  mostrarTotais: boolean;
  mostrarObservacao: boolean;
  mostrarAssinatura: boolean;
  // Guarda o que se esconde (e não o que se mostra): um campo novo do documento aparece sozinho nos espelhos antigos.
  camposOcultos: string[];
  colunasOcultas: string[];
}

export const CONFIG_PADRAO: ConfigDoEspelho = {
  papel: "a4",
  paisagem: false,
  margem: 14,
  letra: 10.5,
  vias: 1,
  titulo: "",
  cabecalho: "",
  rodape: "",
  mostrarEmpresa: true,
  mostrarTotais: true,
  mostrarObservacao: true,
  mostrarAssinatura: true,
  camposOcultos: [],
  colunasOcultas: [],
};

const entre = (valor: number, minimo: number, maximo: number) => Math.min(Math.max(valor, minimo), maximo);

/** O que veio gravado, completado com o padrão: o que faltar ou tiver outro tipo é ignorado. */
export function lerConfig(texto: string): ConfigDoEspelho {
  let gravado: Record<string, unknown> = {};
  try {
    gravado = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    return CONFIG_PADRAO;
  }
  const config = Object.fromEntries(
    Object.entries(CONFIG_PADRAO).map(([chave, padrao]) => {
      const v = gravado?.[chave];
      const mesmoTipo = Array.isArray(padrao) ? Array.isArray(v) : typeof v === typeof padrao;
      return [chave, mesmoTipo ? v : padrao];
    }),
  ) as unknown as ConfigDoEspelho;
  return {
    ...config,
    papel: PAPEIS.some((p) => p.valor === config.papel) ? config.papel : "a4",
    margem: entre(config.margem, 0, 40),
    letra: entre(config.letra, 6, 18),
    vias: entre(Math.round(config.vias), 1, 3),
  };
}

export function papelDe(config: ConfigDoEspelho) {
  const papel = PAPEIS.find((p) => p.valor === config.papel) ?? PAPEIS[0];
  const deitado = config.paisagem && papel.altura !== null;
  return { ...papel, bobina: papel.altura === null, largura: deitado ? papel.altura! : papel.largura, altura: deitado ? papel.largura : papel.altura };
}

/** O documento como o espelho manda mostrar. */
export function aplicarEspelho(documento: DocumentoImpresso, config: ConfigDoEspelho): DocumentoImpresso {
  const visiveis = documento.colunas.flatMap((c, i) => (config.colunasOcultas.includes(c.titulo) ? [] : [i]));
  return {
    ...documento,
    titulo: config.titulo.trim() || documento.titulo,
    campos: documento.campos.filter(([rotulo]) => !config.camposOcultos.includes(rotulo)),
    colunas: visiveis.map((i) => documento.colunas[i]!),
    linhas: documento.linhas.map((linha) => visiveis.map((i) => linha[i] ?? "")),
    totais: config.mostrarTotais ? documento.totais : [],
    observacao: config.mostrarObservacao ? documento.observacao : null,
    assinatura: config.mostrarAssinatura ? documento.assinatura : undefined,
    rodape: [documento.rodape, config.rodape.trim()].filter(Boolean).join("\n") || undefined,
  };
}

/** Os estilos da folha, os mesmos na pré-visualização e no papel: sempre preto no branco. */
export function estiloDaFolha(config: ConfigDoEspelho): string {
  const celula = papelDe(config).bobina ? "0.6mm 0.8mm" : "1.2mm 2mm";
  const f = ".folha-impressa";
  return `
${f} { color: black; background: white; font-size: ${config.letra}pt; line-height: 1.4; text-align: left; }
${f} h1 { font-size: 1.43em; font-weight: 700; margin: 0 0 3mm; }
${f} p { margin: 0 0 1mm; white-space: pre-line; }
${f} table { width: 100%; border-collapse: collapse; margin-top: 5mm; }
${f} th, ${f} td { border-bottom: 1px solid silver; padding: ${celula}; text-align: left; vertical-align: top; }
${f} .numero { text-align: right; white-space: nowrap; }
${f} tr { break-inside: avoid; }
${f} .totais { margin-top: 4mm; text-align: right; }
${f} .assinatura { margin: 20mm auto 0; max-width: 90mm; border-top: 1px solid black; padding-top: 1mm; text-align: center; break-inside: avoid; }
${f} .rodape { margin-top: 6mm; font-size: 0.86em; color: dimgray; }
`;
}

/** Na tela a cópia de impressão não aparece; no papel é a única coisa que aparece. */
export function estiloDeImpressao(config: ConfigDoEspelho): string {
  const papel = papelDe(config);
  return `
@media screen { .impressao-de-documento { display: none; } }
@media print {
  @page { size: ${papel.largura}mm ${papel.altura ?? 297}mm; margin: ${config.margem}mm; }
  html, body { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; background: white !important; }
  body > *:not(.impressao-de-documento) { display: none !important; }
  .impressao-de-documento .folha-impressa + .folha-impressa { break-before: page; }
}
${estiloDaFolha(config)}`;
}

export interface Espelho {
  /** Vazio no espelho do sistema, que não se grava nem se apaga. */
  id: string;
  nome: string;
  padrao: boolean;
  versao: number;
  config: ConfigDoEspelho;
}

export const ESPELHO_DO_SISTEMA: Espelho = { id: "", nome: "Do sistema", padrao: false, versao: 0, config: CONFIG_PADRAO };

/** O que abre: o marcado como padrão; sem padrão, o último visto neste computador. */
export function escolherEspelho(espelhos: Espelho[], ultimoId: string | null): Espelho {
  return espelhos.find((e) => e.padrao) ?? espelhos.find((e) => e.id === ultimoId) ?? ESPELHO_DO_SISTEMA;
}

const chaveDoUltimo = (tipo: TipoDeDocumento) => `espelho:${tipo}`;
export const lerUltimoEspelho = (tipo: TipoDeDocumento) => localStorage.getItem(chaveDoUltimo(tipo));
export const gravarUltimoEspelho = (tipo: TipoDeDocumento, id: string) => localStorage.setItem(chaveDoUltimo(tipo), id);

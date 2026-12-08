import { z } from "zod";
import { FAMILIA_PROPRIA, MAXIMO_DE_FONTES, TAMANHO_MAXIMO_DA_FONTE } from "../fontes";
import { AREA_PADRAO, FONTES, novoId, VERSAO_DO_FORMATO, type Documento, type Elemento } from "../modelo";
import { MODELO_PADRAO } from "../modeloPadrao";

/**
 * O arquivo que leva um modelo de uma empresa a outra (ou que uma IA escreve). Como vem de fora, tudo é conferido antes de
 * virar modelo: o que dá para completar (ids, nomes, fundo) é completado; tipo ou valor errado é recusado, dizendo onde.
 */
export const TIPO_DO_ARQUIVO = "clezarerp/modelo-de-catalogo";
const TAMANHO_DO_NOME = 100;

export interface ArquivoDeModelo {
  nome: string;
  documento: Documento;
  /** Chave usada no documento → conteúdo da imagem em base64. */
  imagens: Record<string, string>;
}

export type Leitura = { ok: true; arquivo: ArquivoDeModelo } | { ok: false; erros: string[] };

export const TIPOS_DE_ELEMENTO = ["texto", "forma", "linha", "desenho", "imagem", "botao", "selos", "tamanhos", "indice"] as const;
export const CORES_ESPECIAIS = ["", "empresa", "destaque", "destaque-suave"];

const HEXA = /^#[0-9a-f]{6}$/i;
const cor = z.string().refine((c) => CORES_ESPECIAIS.includes(c) || HEXA.test(c), { message: 'use "#rrggbb", "empresa", "destaque", "destaque-suave" ou ""' });
const hexa = z.string().regex(HEXA, { message: 'use "#rrggbb"' });

/** Aceita o nome curto ("Georgia") no lugar da lista inteira de fontes. */
const fonte = z.string().transform((valor, contexto) => {
  const achada = FONTES.find((f) => f.valor === valor || f.rotulo.toLowerCase() === valor.toLowerCase());
  if (achada) return achada.valor;
  if (FAMILIA_PROPRIA.test(valor)) return valor;
  contexto.addIssue({ code: "custom", message: `use uma destas fontes: ${FONTES.map((f) => f.rotulo).join(", ")}` });
  return z.NEVER;
});

const medida = z.number().min(-1000).max(1000);
const tamanho = z.number().min(0).max(1000);

const elemento = z.object({
  id: z.string().optional(),
  tipo: z.enum(TIPOS_DE_ELEMENTO),
  x: medida,
  y: medida,
  largura: tamanho,
  altura: tamanho,
  rotacao: z.number().optional(),
  cor: cor.optional(),
  fundo: cor.optional(),
  borda: cor.optional(),
  espessura: tamanho.optional(),
  raio: tamanho.optional(),
  texto: z.string().max(5000).optional(),
  fonte: fonte.optional(),
  tamanho: z.number().min(1).max(300).optional(),
  negrito: z.boolean().optional(),
  italico: z.boolean().optional(),
  alinhamento: z.enum(["left", "center", "right"]).optional(),
  centrado: z.boolean().optional(),
  origem: z.enum(["arquivo", "logo", "foto"]).optional(),
  imagemChave: z.string().optional(),
  ajuste: z.enum(["contain", "cover"]).optional(),
  link: z.enum(["whatsapp", "instagram", "site", "pagina"]).optional(),
  mensagem: z.string().max(1000).optional(),
  linkUrl: z.string().max(500).optional(),
  linkPaginaId: z.string().optional(),
  opacidade: z.number().min(0).max(1).optional(),
  sublinhado: z.boolean().optional(),
  entrelinha: z.number().min(0.5).max(5).optional(),
  espacamento: z.number().min(-20).max(100).optional(),
  forma: z.enum(["elipse", "poligono", "estrela"]).optional(),
  lados: z.number().int().min(3).max(30).optional(),
  tracejado: z.boolean().optional(),
  pontaInicial: z.literal("seta").optional(),
  pontaFinal: z.literal("seta").optional(),
  pontos: z.array(z.tuple([z.number(), z.number()])).max(5000).optional(),
  fechado: z.boolean().optional(),
  curvo: z.boolean().optional(),
  foco: z.object({ x: z.number(), y: z.number() }).optional(),
  travarProporcao: z.boolean().optional(),
  nome: z.string().optional(),
  oculto: z.boolean().optional(),
  bloqueado: z.boolean().optional(),
  grupo: z.string().optional(),
  grupoNome: z.string().optional(),
  grupos: z.array(z.object({ titulo: z.string().max(60).default(""), tamanhos: z.array(z.string().max(20)).max(60) })).max(12).optional(),
  indice: z
    .object({
      estilo: z.enum(["pontilhado", "linhas"]).optional(),
      colunas: z.number().int().min(1).max(4).optional(),
      espaco: z.number().min(0).max(50).optional(),
      nomes: z.enum(["ultimo", "principais"]).optional(),
      semPagina: z.boolean().optional(),
      semCores: z.boolean().optional(),
      ocultas: z.array(z.string()).max(200).optional(),
      escritos: z.array(z.object({ texto: z.string().max(200), paginaId: z.string().optional(), pagina: z.number().int().min(1).max(999).optional() })).max(60).optional(),
      escritosDepois: z.boolean().optional(),
      semCategorias: z.boolean().optional(),
    })
    .optional(),
  sobreCartoes: z.boolean().optional(),
  quadro: z
    .object({
      cores: z.array(cor).max(8).optional(),
      legenda: z.string().max(30).optional(),
      largura: z.number().min(8).max(200).optional(),
      raio: z.number().min(0).max(100).optional(),
      contorno: z.boolean().optional(),
    })
    .optional(),
  selo: z.object({ mostrar: z.enum(["nome", "imagem"]).optional(), deitado: z.boolean().optional() }).optional(),
  semEstoque: z.enum(["riscar", "esconder"]).optional(),
  numeroDaFoto: z.number().int().min(1).max(10).optional(),
});

const area = z.object({
  x: medida,
  y: medida,
  largura: z.number().min(10).max(1000),
  altura: z.number().min(10).max(1000),
  colunas: z.number().int().min(1).max(8),
  linhas: z.number().int().min(1).max(12),
  espaco: tamanho,
});

const pagina = z.object({
  id: z.string().optional(),
  nome: z.string().optional(),
  tipo: z.enum(["fixa", "produtos"]),
  fundo: cor.default("#ffffff"),
  elementos: z.array(elemento).max(500).default([]),
  area: area.optional(),
  antesDaCategoria: z.string().optional(),
});

const documento = z.object({
  versao: z.literal(VERSAO_DO_FORMATO).default(VERSAO_DO_FORMATO),
  destaques: z.array(hexa).min(1).default(MODELO_PADRAO.destaques),
  paginas: z.array(pagina).min(1).max(100),
  cartao: z.object({ largura: z.number().min(10).max(420), altura: z.number().min(10).max(420), elementos: z.array(elemento).max(200) }).optional(),
  folha: z.object({ largura: z.number().min(80).max(420), altura: z.number().min(80).max(420) }).optional(),
  coresPorCategoria: z.record(z.string(), hexa).optional(),
  fontes: z
    .array(z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/i), nome: z.string().max(40), dados: z.string().max(Math.ceil(TAMANHO_MAXIMO_DA_FONTE / 3) * 4).regex(/^[a-z0-9+/]+={0,2}$/i, { message: "não é um arquivo em base64" }) }))
    .max(MAXIMO_DE_FONTES)
    .optional(),
});

/** Os ids são só para o editor distinguir uma coisa da outra: o que faltar ou repetir ganha um novo. */
function completar(lido: z.infer<typeof documento>): Documento {
  const usados = new Set<string>();
  const unico = (id: string | undefined) => {
    let novo = id || novoId();
    while (usados.has(novo)) novo = novoId();
    usados.add(novo);
    return novo;
  };
  const comIds = (elementos: z.infer<typeof elemento>[]): Elemento[] => elementos.map((e) => ({ ...e, id: unico(e.id) }));
  const cartao = lido.cartao ?? MODELO_PADRAO.cartao;
  return {
    versao: lido.versao,
    destaques: lido.destaques,
    paginas: lido.paginas.map((p, i) => ({
      ...p,
      id: unico(p.id),
      nome: p.nome || `Página ${i + 1}`,
      elementos: comIds(p.elementos),
      area: p.tipo === "produtos" ? (p.area ?? { ...AREA_PADRAO }) : undefined,
    })),
    cartao: { ...cartao, elementos: comIds(cartao.elementos) },
    folha: lido.folha,
    coresPorCategoria: lido.coresPorCategoria,
    fontes: lido.fontes,
  };
}

const NOMES: Record<string, string> = { paginas: "página", elementos: "elemento", destaques: "destaque", pontos: "ponto" };

/** ["paginas", 0, "elementos", 2, "cor"] vira "página 1, elemento 3, cor". */
function onde(caminho: PropertyKey[]): string {
  const partes: string[] = [];
  for (let i = 0; i < caminho.length; i++) {
    const proximo = caminho[i + 1];
    const nome = String(caminho[i]);
    if (typeof proximo === "number") {
      partes.push(`${NOMES[nome] ?? nome} ${proximo + 1}`);
      i++;
    } else partes.push(nome);
  }
  return partes.join(", ") || "arquivo";
}

function descrever(problema: z.core.$ZodIssue): string {
  const motivo =
    problema.code === "custom" || problema.code === "invalid_format"
      ? problema.message
      : problema.code === "invalid_type"
        ? `falta ou não é do tipo certo (esperado: ${problema.expected})`
        : problema.code === "invalid_value"
          ? `use ${problema.values.map((v) => JSON.stringify(v)).join(" ou ")}`
          : problema.code === "too_small"
            ? `o mínimo é ${problema.minimum}`
            : problema.code === "too_big"
              ? `o máximo é ${problema.maximum}`
              : "valor inválido";
  return `${onde(problema.path)}: ${motivo}`;
}

/** A resposta de uma IA costuma vir cercada de texto e de ```: pega só o JSON. */
function extrairJson(texto: string): unknown {
  const bloco = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/.exec(texto)?.[1];
  const entreChaves = texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1);
  for (const candidato of [texto, bloco, entreChaves]) {
    if (!candidato) continue;
    try {
      return JSON.parse(candidato);
    } catch {
      // Tenta o próximo recorte.
    }
  }
  return undefined;
}

const objeto = (valor: unknown): Record<string, unknown> => (valor && typeof valor === "object" ? (valor as Record<string, unknown>) : {});

/** Lê o arquivo exportado, ou só o desenho (como uma IA pode devolver). `nomeSemOutro` vale quando o arquivo não traz nome. */
export function lerArquivo(texto: string, nomeSemOutro: string): Leitura {
  const bruto = objeto(extrairJson(texto));
  const soDesenho = "paginas" in bruto;
  if (!soDesenho && !("documento" in bruto)) return { ok: false, erros: ["O arquivo não é um modelo de catálogo: não há um JSON com o desenho."] };

  const lido = documento.safeParse(soDesenho ? bruto : bruto.documento);
  if (!lido.success) return { ok: false, erros: lido.error.issues.map(descrever) };

  const nome = (typeof bruto.nome === "string" && bruto.nome.trim()) || nomeSemOutro;
  const imagens = Object.fromEntries(Object.entries(objeto(bruto.imagens)).filter((par): par is [string, string] => typeof par[1] === "string"));
  return { ok: true, arquivo: { nome: nome.slice(0, TAMANHO_DO_NOME), documento: completar(lido.data), imagens } };
}

export function escreverArquivo({ nome, documento: desenho, imagens }: ArquivoDeModelo): string {
  return JSON.stringify({ tipo: TIPO_DO_ARQUIVO, nome, documento: desenho, imagens }, null, 2);
}

/** Troca a chave de cada imagem do desenho; a que `chaveNova` não conhecer sai (o elemento fica, vazio). */
export function trocarImagens(desenho: Documento, chaveNova: (chave: string) => string | undefined): Documento {
  const trocar = (elementos: Elemento[]) => elementos.map((e) => (e.imagemChave ? { ...e, imagemChave: chaveNova(e.imagemChave) } : e));
  return {
    ...desenho,
    paginas: desenho.paginas.map((p) => ({ ...p, elementos: trocar(p.elementos) })),
    cartao: { ...desenho.cartao, elementos: trocar(desenho.cartao.elementos) },
  };
}

export function chavesDasImagens(desenho: Documento): string[] {
  const elementos = [...desenho.paginas.flatMap((p) => p.elementos), ...desenho.cartao.elementos];
  return [...new Set(elementos.flatMap((e) => (e.imagemChave ? [e.imagemChave] : [])))];
}

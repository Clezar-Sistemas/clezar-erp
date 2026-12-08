import { novoId, papelDe, type Papel, type Documento, type Elemento, type Pagina, type TipoDeElemento, AREA_PADRAO } from "../modelo";
import { envelope, type Caixa } from "./geometria";

/** As mudanças no modelo, sem tela. Todas devolvem um documento novo (é o que permite desfazer). */

/** O que está na prancheta: o cartão do produto ou uma página (pelo id). */
export const CARTAO = "cartao";

export function tamanhoDaSuperficie(d: Documento, superficie: string) {
  return superficie === CARTAO ? { largura: d.cartao.largura, altura: d.cartao.altura } : papelDe(d);
}

/**
 * Troca o tamanho das páginas levando junto o que está nelas: posições e caixas acompanham a largura e a altura novas, e as
 * letras encolhem ou crescem pelo menor dos dois. O cartão não muda, porque já se ajusta ao espaço.
 */
export function mudarFormato(d: Documento, nova: Papel): Documento {
  const atual = papelDe(d);
  const sx = nova.largura / atual.largura;
  const sy = nova.altura / atual.altura;
  const menor = Math.min(sx, sy);
  const n = (v: number) => Math.round(v * 10) / 10;
  const caixa = <T extends Caixa>(c: T): T => ({ ...c, x: n(c.x * sx), y: n(c.y * sy), largura: n(c.largura * sx), altura: n(c.altura * sy) });
  const elemento = (e: Elemento): Elemento => ({
    ...caixa(e),
    ...(e.tamanho && { tamanho: Math.max(4, n(e.tamanho * menor)) }),
    ...(e.raio && { raio: n(e.raio * menor) }),
    ...(e.espessura && { espessura: n(e.espessura * menor) }),
  });
  return {
    ...d,
    folha: { largura: nova.largura, altura: nova.altura },
    paginas: d.paginas.map((p) => ({ ...p, elementos: p.elementos.map(elemento), area: p.area && { ...caixa(p.area), espaco: n(p.area.espaco * menor) } })),
  };
}

export function elementosDe(d: Documento, superficie: string): Elemento[] {
  return superficie === CARTAO ? d.cartao.elementos : (d.paginas.find((p) => p.id === superficie)?.elementos ?? []);
}

export function comElementos(d: Documento, superficie: string, mudar: (elementos: Elemento[]) => Elemento[]): Documento {
  if (superficie === CARTAO) return { ...d, cartao: { ...d.cartao, elementos: mudar(d.cartao.elementos) } };
  return { ...d, paginas: d.paginas.map((p) => (p.id === superficie ? { ...p, elementos: mudar(p.elementos) } : p)) };
}

export function mudarElementos(d: Documento, superficie: string, ids: string[], mudanca: Partial<Elemento>): Documento {
  return comElementos(d, superficie, (es) => es.map((e) => (ids.includes(e.id) ? { ...e, ...mudanca } : e)));
}

export function mudarPagina(d: Documento, id: string, mudanca: Partial<Pagina>): Documento {
  return { ...d, paginas: d.paginas.map((p) => (p.id === id ? { ...p, ...mudanca } : p)) };
}

export const removerElementos = (d: Documento, superficie: string, ids: string[]) => comElementos(d, superficie, (es) => es.filter((e) => !ids.includes(e.id)));

/** Os ids pedidos mais os companheiros de grupo deles. */
export function comOGrupo(elementos: Elemento[], ids: string[]): string[] {
  const grupos = new Set(elementos.filter((e) => ids.includes(e.id) && e.grupo).map((e) => e.grupo));
  return elementos.filter((e) => ids.includes(e.id) || (e.grupo && grupos.has(e.grupo))).map((e) => e.id);
}

/** Junta os elementos num grupo, que fica na profundidade do que estava mais à frente. */
export function agrupar(d: Documento, superficie: string, ids: string[]): Documento {
  if (ids.length < 2) return d;
  return comElementos(d, superficie, (es) => {
    const numero = new Set(es.map((e) => e.grupo).filter(Boolean)).size + 1;
    const grupo = novoId();
    const ultimo = es.reduce((maior, e, i) => (ids.includes(e.id) ? i : maior), -1);
    const frente = es[ultimo]?.sobreCartoes;
    const membros = es.filter((e) => ids.includes(e.id)).map((e) => ({ ...e, grupo, grupoNome: `Grupo ${numero}`, sobreCartoes: frente }));
    const posicao = es.slice(0, ultimo + 1).filter((e) => !ids.includes(e.id)).length;
    const resto = es.filter((e) => !ids.includes(e.id));
    return [...resto.slice(0, posicao), ...membros, ...resto.slice(posicao)];
  });
}

export const desagrupar = (d: Documento, superficie: string, ids: string[]) => mudarElementos(d, superficie, comOGrupo(elementosDe(d, superficie), ids), { grupo: undefined, grupoNome: undefined });

export type Profundidade = "frente" | "avancar" | "recuar" | "fundo";

/** Leva os elementos para outra camada: o último da lista fica por cima. */
export function reordenar(d: Documento, superficie: string, ids: string[], para: Profundidade): Documento {
  return comElementos(d, superficie, (es) => {
    // Na página de produtos, "para a frente" também passa por cima dos cartões, e "para o fundo" volta para baixo.
    const temCartoes = d.paginas.find((p) => p.id === superficie)?.tipo === "produtos";
    const sobre = para === "frente" ? true : para === "fundo" ? undefined : null;
    const marcados = es.filter((e) => ids.includes(e.id)).map((e) => (temCartoes && sobre !== null ? { ...e, sobreCartoes: sobre } : e));
    const resto = es.filter((e) => !ids.includes(e.id));
    if (marcados.length === 0) return es;
    if (para === "frente") return [...resto, ...marcados];
    if (para === "fundo") return [...marcados, ...resto];
    const primeiro = es.findIndex((e) => ids.includes(e.id));
    const posicao = es.slice(0, primeiro).filter((e) => !ids.includes(e.id)).length + (para === "avancar" ? 1 : -1);
    const destino = Math.max(0, Math.min(resto.length, posicao));
    return [...resto.slice(0, destino), ...marcados, ...resto.slice(destino)];
  });
}

/** Onde soltar na lista de camadas: "acima" é ficar à frente do alvo. */
export type Lugar = "acima" | "abaixo";

/**
 * Arrastar na lista de camadas. Levar um grupo inteiro mantém o grupo (e ele não entra dentro de outro); levar um elemento solto
 * faz ele entrar no grupo do alvo, ou sair do que estava.
 */
export function moverCamadas(d: Documento, superficie: string, ids: string[], alvoId: string, lugar: Lugar): Documento {
  if (ids.includes(alvoId)) return d;
  return comElementos(d, superficie, (es) => {
    const alvo = es.find((e) => e.id === alvoId);
    if (!alvo) return es;
    const movidos = es.filter((e) => ids.includes(e.id));
    const resto = es.filter((e) => !ids.includes(e.id));
    const grupos = new Set(movidos.map((e) => e.grupo));
    const inteiro = movidos.length > 1 && grupos.size === 1 && movidos[0]!.grupo !== undefined && resto.every((e) => e.grupo !== movidos[0]!.grupo);
    // Um grupo inteiro encosta no grupo do alvo, por fora.
    const vizinhos = inteiro && alvo.grupo ? resto.filter((e) => e.grupo === alvo.grupo) : [alvo];
    const referencia = lugar === "acima" ? vizinhos.at(-1)! : vizinhos[0]!;
    const posicao = resto.indexOf(referencia) + (lugar === "acima" ? 1 : 0);
    const novos = movidos.map((e) => ({ ...e, sobreCartoes: alvo.sobreCartoes, ...(inteiro ? {} : { grupo: alvo.grupo, grupoNome: alvo.grupoNome }) }));
    return [...resto.slice(0, posicao), ...novos, ...resto.slice(posicao)];
  });
}

/** Cola cópias (um pouco deslocadas) e diz os ids novos, para já saírem selecionadas. Grupo copiado vira outro grupo. */
export function colar(d: Documento, superficie: string, copiados: Elemento[], deslocamento = 4): { documento: Documento; ids: string[] } {
  const grupos = new Map<string, string>();
  const novos = copiados.map((e) => {
    if (e.grupo && !grupos.has(e.grupo)) grupos.set(e.grupo, novoId());
    return { ...e, id: novoId(), x: e.x + deslocamento, y: e.y + deslocamento, grupo: e.grupo && grupos.get(e.grupo), bloqueado: undefined };
  });
  return { documento: comElementos(d, superficie, (es) => [...es, ...novos]), ids: novos.map((e) => e.id) };
}

export type Alinhamento = "esquerda" | "centro" | "direita" | "topo" | "meio" | "base";

/** Um só elemento (ou grupo) se alinha na folha; vários, entre si. */
export function alinhar(d: Documento, superficie: string, ids: string[], onde: Alinhamento): Documento {
  const unidades = unidadesDe(elementosDe(d, superficie), ids);
  if (unidades.length === 0) return d;
  const alvo = unidades.length > 1 ? envelope(unidades.map((u) => envelope(u))) : { x: 0, y: 0, ...tamanhoDaSuperficie(d, superficie) };
  const desvios = new Map<string, [number, number]>();
  for (const unidade of unidades) {
    const c = envelope(unidade);
    const dx = onde === "esquerda" ? alvo.x - c.x : onde === "centro" ? alvo.x + (alvo.largura - c.largura) / 2 - c.x : onde === "direita" ? alvo.x + alvo.largura - c.largura - c.x : 0;
    const dy = onde === "topo" ? alvo.y - c.y : onde === "meio" ? alvo.y + (alvo.altura - c.altura) / 2 - c.y : onde === "base" ? alvo.y + alvo.altura - c.altura - c.y : 0;
    for (const e of unidade) desvios.set(e.id, [dx, dy]);
  }
  return deslocar(d, superficie, desvios);
}

/** Iguala o espaço entre três ou mais, mantendo o primeiro e o último no lugar. */
export function distribuir(d: Documento, superficie: string, ids: string[], eixo: "horizontal" | "vertical"): Documento {
  const [pos, tam] = eixo === "horizontal" ? (["x", "largura"] as const) : (["y", "altura"] as const);
  const unidades = unidadesDe(elementosDe(d, superficie), ids)
    .map((u) => ({ u, c: envelope(u) }))
    .sort((a, b) => a.c[pos] - b.c[pos]);
  if (unidades.length < 3) return d;
  const inicio = unidades[0]!.c[pos];
  const fim = unidades.at(-1)!.c[pos] + unidades.at(-1)!.c[tam];
  const espaco = (fim - inicio - unidades.reduce((s, x) => s + x.c[tam], 0)) / (unidades.length - 1);
  const desvios = new Map<string, [number, number]>();
  let atual = inicio;
  for (const { u, c } of unidades) {
    for (const e of u) desvios.set(e.id, eixo === "horizontal" ? [atual - c.x, 0] : [0, atual - c.y]);
    atual += c[tam] + espaco;
  }
  return deslocar(d, superficie, desvios);
}

/** Um grupo conta como uma coisa só para alinhar e distribuir. */
function unidadesDe(elementos: Elemento[], ids: string[]): Elemento[][] {
  const porChave = new Map<string, Elemento[]>();
  for (const e of elementos.filter((x) => ids.includes(x.id))) porChave.set(e.grupo ?? e.id, [...(porChave.get(e.grupo ?? e.id) ?? []), e]);
  return [...porChave.values()];
}

export function deslocar(d: Documento, superficie: string, desvios: Map<string, [number, number]>): Documento {
  const n = (v: number) => Math.round(v * 10) / 10;
  return comElementos(d, superficie, (es) =>
    es.map((e) => {
      const desvio = desvios.get(e.id);
      return desvio ? { ...e, x: n(e.x + desvio[0]), y: n(e.y + desvio[1]) } : e;
    }),
  );
}

export type Novidade =
  | "texto" | "retangulo" | "circulo" | "poligono" | "estrela" | "linha" | "seta" | "desenho"
  | "logo" | "botao" | "indice" | "tamanhos" | "foto" | "selos" | "arquivo";

export interface Opcoes {
  /** Onde nascer; sem isso, no meio da superfície com o tamanho padrão. */
  caixa?: Partial<Caixa>;
  extra?: Partial<Elemento>;
}

const FONTE = "Helvetica, Arial, sans-serif";

const MODELOS: Record<Novidade, [TipoDeElemento, number, number, Partial<Elemento>]> = {
  texto: ["texto", 60, 10, { texto: "Novo texto", fonte: FONTE, tamanho: 12, cor: "#232733", alinhamento: "left" }],
  retangulo: ["forma", 40, 25, { fundo: "destaque-suave" }],
  circulo: ["forma", 30, 30, { fundo: "destaque-suave", forma: "elipse" }],
  poligono: ["forma", 32, 30, { fundo: "destaque-suave", forma: "poligono", lados: 6 }],
  estrela: ["forma", 32, 31, { fundo: "destaque", forma: "estrela", lados: 5 }],
  linha: ["linha", 60, 4, { borda: "#232733", espessura: 0.6 }],
  seta: ["linha", 60, 4, { borda: "#232733", espessura: 0.6, pontaFinal: "seta" }],
  desenho: ["desenho", 40, 20, { borda: "#232733", espessura: 0.8 }],
  logo: ["imagem", 40, 30, { origem: "logo", ajuste: "contain" }],
  foto: ["imagem", 50, 50, { origem: "foto", ajuste: "contain" }],
  arquivo: ["imagem", 60, 45, { origem: "arquivo", ajuste: "contain", travarProporcao: true }],
  botao: ["botao", 60, 10, { texto: "PEDIR PELO WHATSAPP", link: "whatsapp", mensagem: "Olá! Vi o catálogo.", fundo: "#3d8a4e", cor: "#ffffff", fonte: FONTE, tamanho: 9, negrito: true, raio: 20 }],
  indice: ["indice", 120, 60, { fonte: FONTE, tamanho: 10, negrito: true }],
  tamanhos: ["tamanhos", 150, 40, { fonte: FONTE, tamanho: 16, negrito: true }],
  selos: ["selos", 40, 20, { fonte: FONTE, tamanho: 7, negrito: true, cor: "#e07b24", alinhamento: "right" }],
};

export function novoElemento(d: Documento, superficie: string, qual: Novidade, { caixa = {}, extra }: Opcoes = {}): Elemento {
  const area = tamanhoDaSuperficie(d, superficie);
  const [tipo, larguraPadrao, alturaPadrao, base] = MODELOS[qual];
  const largura = caixa.largura ?? larguraPadrao;
  const altura = caixa.altura ?? alturaPadrao;
  return {
    id: novoId(),
    tipo,
    largura,
    altura,
    x: caixa.x ?? Math.round((area.largura - largura) / 2),
    y: caixa.y ?? Math.round((area.altura - altura) / 2),
    rotacao: caixa.rotacao,
    ...base,
    ...extra,
  };
}

export function novaPagina(tipo: Pagina["tipo"]): Pagina {
  return {
    id: novoId(),
    nome: tipo === "produtos" ? "Produtos" : "Página nova",
    tipo,
    fundo: "#ffffff",
    elementos: [],
    ...(tipo === "produtos" ? { area: { ...AREA_PADRAO } } : {}),
  };
}

export function duplicarPagina(d: Documento, id: string): { documento: Documento; id: string } {
  const indice = d.paginas.findIndex((p) => p.id === id);
  if (indice < 0) return { documento: d, id };
  const original = d.paginas[indice]!;
  const copia = { ...original, id: novoId(), nome: `${original.nome} (cópia)`, elementos: original.elementos.map((e) => ({ ...e, id: novoId() })) };
  return { documento: { ...d, paginas: [...d.paginas.slice(0, indice + 1), copia, ...d.paginas.slice(indice + 1)] }, id: copia.id };
}

export function moverPaginaPara(d: Documento, id: string, indice: number): Documento {
  const de = d.paginas.findIndex((p) => p.id === id);
  const para = Math.max(0, Math.min(d.paginas.length - 1, indice));
  if (de < 0 || de === para) return d;
  const paginas = d.paginas.filter((p) => p.id !== id);
  paginas.splice(para, 0, d.paginas[de]!);
  return { ...d, paginas };
}

const ROTULOS: Record<TipoDeElemento, string> = { texto: "Texto", forma: "Forma", linha: "Linha", desenho: "Desenho", imagem: "Imagem", botao: "Botão", selos: "Selos", tamanhos: "Tamanhos", indice: "Índice" };

export function nomeDoElemento(e: Elemento): string {
  if (e.nome) return e.nome;
  if (e.texto) return `${ROTULOS[e.tipo]}: ${e.texto.slice(0, 30)}`;
  if (e.forma) return { elipse: "Elipse", poligono: "Polígono", estrela: "Estrela" }[e.forma];
  if (e.tipo === "linha" && e.pontaFinal) return "Seta";
  if (e.origem === "logo") return "Logo da empresa";
  if (e.origem === "foto") return "Foto do produto";
  return ROTULOS[e.tipo];
}

/** O que o sistema preenche sozinho ao gerar o catálogo (e o que é isso); `null` para desenho que sai como foi feito. */
export function dadoAutomatico(e: Elemento): string | null {
  if (e.tipo === "indice" && !e.indice?.semCategorias) return "Lista as categorias e a página de cada uma.";
  if (e.tipo === "tamanhos" && !e.grupos?.length) return "Mostra os tamanhos dos produtos; na página de uma categoria, os dela.";
  if (e.tipo === "selos") return "Mostra os selos de cada produto.";
  if (e.origem === "logo") return "A logo do cadastro da empresa.";
  if (e.origem === "foto") return "A foto principal de cada produto.";
  if (e.texto && /\{[a-z.]+\}/.test(e.texto)) return "Os campos entre chaves são trocados pelos dados.";
  if (e.tipo === "botao") return "Abre o WhatsApp da empresa.";
  return null;
}

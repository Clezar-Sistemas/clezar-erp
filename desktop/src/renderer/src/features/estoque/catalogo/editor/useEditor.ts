import { useCallback, useRef, useState } from "react";
import type { Documento, Elemento } from "../modelo";
import { agrupar, alinhar, CARTAO, colar, comOGrupo, desagrupar, deslocar, distribuir, elementosDe, mudarElementos, mudarPagina, novoElemento, removerElementos, reordenar, type Alinhamento, type Novidade, type Opcoes, type Profundidade } from "./documento";
import { desfazer, novoHistorico, refazer, registrar, type Caixa, type Historico } from "./geometria";

/** A área dos cartões se seleciona e se arrasta como um elemento, com este id. */
export const AREA = "area";

export type Ferramenta = "selecionar" | "mao" | "texto" | "retangulo" | "circulo" | "poligono" | "estrela" | "linha" | "seta" | "lapis" | "caneta";

/** O estado do editor e o que se pode fazer com ele. Não fala com o servidor nem desenha nada. */
export function useEditor(inicial: Documento) {
  const [historico, setHistorico] = useState<Historico<Documento>>(() => novoHistorico(inicial));
  const documento = historico.atual;
  const [escolhida, setSuperficie] = useState(inicial.paginas[0]?.id ?? CARTAO);
  const [selecao, selecionar] = useState<string[]>([]);
  const [ferramenta, setFerramenta] = useState<Ferramenta>("selecionar");
  const copiados = useRef<Elemento[]>([]);

  // Uma página desfeita deixa de existir: vale a primeira no lugar.
  const superficie = escolhida === CARTAO || documento.paginas.some((p) => p.id === escolhida) ? escolhida : documento.paginas[0]!.id;
  const elementos = elementosDe(documento, superficie);
  const selecionados = elementos.filter((e) => selecao.includes(e.id));
  /** Os que se pode mover e apagar: bloqueado só muda quando é desbloqueado. */
  const livres = selecionados.filter((e) => !e.bloqueado).map((e) => e.id);

  /** `grupo` junta mudanças seguidas (um arraste, a digitação num campo) num passo só de desfazer. */
  const atualizar = useCallback((mudanca: (d: Documento) => Documento, grupo?: string) => setHistorico((h) => registrar(h, mudanca(h.atual), grupo)), []);

  function abrir(nova: string) {
    setSuperficie(nova);
    selecionar([]);
  }

  function adicionar(qual: Novidade, opcoes?: Opcoes) {
    const novo = novoElemento(documento, superficie, qual, opcoes);
    atualizar((d) => ({ ...d, ...(superficie === CARTAO ? { cartao: { ...d.cartao, elementos: [...d.cartao.elementos, novo] } } : { paginas: d.paginas.map((p) => (p.id === superficie ? { ...p, elementos: [...p.elementos, novo] } : p)) }) }));
    selecionar([novo.id]);
    return novo.id;
  }

  function excluir() {
    if (livres.length === 0) return;
    atualizar((d) => removerElementos(d, superficie, livres));
    selecionar([]);
  }

  function colarElementos(origem: Elemento[], deslocamento?: number) {
    if (origem.length === 0) return;
    const resultado = colar(documento, superficie, origem, deslocamento);
    atualizar(() => resultado.documento);
    selecionar(resultado.ids);
  }

  return {
    documento,
    superficie,
    elementos,
    selecao,
    selecionados,
    livres,
    ferramenta,
    setFerramenta,
    selecionar,
    abrir,
    atualizar,
    adicionar,
    excluir,
    copiar: () => {
      if (selecionados.length > 0) copiados.current = selecionados;
    },
    colar: () => colarElementos(copiados.current),
    temCopia: () => copiados.current.length > 0,
    duplicar: () => colarElementos(selecionados),
    selecionarTudo: () => selecionar(elementos.filter((e) => !e.bloqueado && !e.oculto).map((e) => e.id)),
    /** Seleciona pelo clique: quem está num grupo traz o grupo junto. */
    selecionarComGrupo: (id: string) => selecionar(comOGrupo(elementos, [id])),
    mudar: (ids: string[], mudanca: Partial<Elemento>, grupo?: string) => atualizar((d) => mudarElementos(d, superficie, ids, mudanca), grupo),
    mudarCaixas(caixas: Record<string, Caixa>, grupo: string) {
      atualizar((d) => {
        let novo = d;
        for (const [id, c] of Object.entries(caixas)) {
          const caixa = { x: c.x, y: c.y, largura: c.largura, altura: c.altura };
          const area = novo.paginas.find((p) => p.id === superficie)?.area;
          novo = id === AREA && area ? mudarPagina(novo, superficie, { area: { ...area, ...caixa } }) : mudarElementos(novo, superficie, [id], { ...caixa, rotacao: c.rotacao });
        }
        return novo;
      }, grupo);
    },
    empurrar(dx: number, dy: number) {
      if (livres.length === 0) return;
      atualizar((d) => deslocar(d, superficie, new Map(livres.map((id) => [id, [dx, dy] as [number, number]]))), `setas-${livres.join()}`);
    },
    agrupar: () => atualizar((d) => agrupar(d, superficie, livres)),
    desagrupar: () => atualizar((d) => desagrupar(d, superficie, selecao)),
    reordenar: (para: Profundidade) => atualizar((d) => reordenar(d, superficie, livres, para)),
    alinhar: (onde: Alinhamento) => atualizar((d) => alinhar(d, superficie, livres, onde)),
    distribuir: (eixo: "horizontal" | "vertical") => atualizar((d) => distribuir(d, superficie, livres, eixo)),
    desfazer: () => setHistorico(desfazer),
    refazer: () => setHistorico(refazer),
    podeDesfazer: historico.antes.length > 0,
    podeRefazer: historico.depois.length > 0,
  };
}

export type Editor = ReturnType<typeof useEditor>;

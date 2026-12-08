import { useCallback, useEffect, useRef, useState, type PointerEvent as EventoDePonteiro, type RefObject } from "react";
import { caixaDosPontos, simplificar, type Ponto } from "../../formas";
import type { AreaDosCartoes } from "../../modelo";
import { comOGrupo, tamanhoDaSuperficie } from "../documento";
import { anguloDoPonteiro, arredondar, comProporcao, cruzam, envelope, escalar, girarEmTorno, grudar, grudarBordas, linhasDeApoio, redimensionar, type Alca, type Caixa, type Guias } from "../geometria";
import { AREA, type Editor } from "../useEditor";
import { PX_POR_MM } from "./useZoom";

/** Margem em que os elementos também grudam, em mm. */
export const MARGEM = 10;

const SEM_GUIAS: Guias = { verticais: [], horizontais: [] };

export interface Rascunho {
  caixa?: Caixa;
  pontos?: Ponto[];
}

let arrastes = 0;

/** O que o mouse faz na folha: mover, redimensionar, girar, selecionar com um laço e desenhar. Tudo em mm. */
export function useGestos({ editor, zoom, folha, area, grudando }: { editor: Editor; zoom: number; folha: RefObject<HTMLDivElement | null>; area?: AreaDosCartoes; grudando: boolean }) {
  const [guias, setGuias] = useState<Guias>(SEM_GUIAS);
  const [medida, setMedida] = useState<string | null>(null);
  const [laco, setLaco] = useState<Caixa | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const soltarAtual = useRef<() => void>(() => {});
  const porPixel = 1 / (PX_POR_MM * zoom);
  const { elementos, selecao, ferramenta, superficie } = editor;
  const tamanho = tamanhoDaSuperficie(editor.documento, superficie);

  useEffect(() => () => soltarAtual.current(), []);
  useEffect(() => setRascunho(null), [ferramenta, superficie]);

  const paraMm = (e: { clientX: number; clientY: number }) => {
    const caixa = folha.current!.getBoundingClientRect();
    return { x: (e.clientX - caixa.left) * porPixel, y: (e.clientY - caixa.top) * porPixel };
  };

  /** Acompanha o ponteiro até soltar, mesmo que ele saia da prancheta. */
  function acompanhar(inicio: { clientX: number; clientY: number }, mover: (dx: number, dy: number, ev: PointerEvent) => void, fim?: (ev: PointerEvent) => void) {
    soltarAtual.current();
    const aoMover = (ev: PointerEvent) => mover((ev.clientX - inicio.clientX) * porPixel, (ev.clientY - inicio.clientY) * porPixel, ev);
    const limpar = () => {
      window.removeEventListener("pointermove", aoMover);
      window.removeEventListener("pointerup", aoSoltar);
      window.removeEventListener("pointercancel", aoSoltar);
    };
    const aoSoltar = (ev: PointerEvent) => {
      limpar();
      setGuias(SEM_GUIAS);
      setMedida(null);
      fim?.(ev);
    };
    soltarAtual.current = limpar;
    window.addEventListener("pointermove", aoMover);
    window.addEventListener("pointerup", aoSoltar);
    window.addEventListener("pointercancel", aoSoltar);
  }

  const caixaDe = (id: string): Caixa | undefined => (id === AREA ? area : elementos.find((e) => e.id === id));
  const originaisDe = (ids: string[]) =>
    ids.flatMap((id) => {
      const caixa = caixaDe(id);
      return caixa && !elementos.find((e) => e.id === id)?.bloqueado ? [[id, caixa] as const] : [];
    });
  const apoio = (fora: string[]) => linhasDeApoio(tamanho, elementos.filter((e) => !fora.includes(e.id) && !e.oculto), MARGEM);

  function arrastar(ev: EventoDePonteiro, id: string) {
    // Com outra ferramenta na mão, o clique sobre um elemento desenha por cima dele.
    if (ev.button !== 0 || ferramenta !== "selecionar") return;
    ev.stopPropagation();
    ev.preventDefault();
    const dele = id === AREA ? [AREA] : comOGrupo(elementos, [id]);
    if (ev.shiftKey && id !== AREA) {
      const fora = selecao.filter((i) => i !== AREA);
      editor.selecionar(fora.includes(id) ? fora.filter((i) => !dele.includes(i)) : [...fora, ...dele]);
      return;
    }
    const juntos = selecao.includes(id) ? selecao : dele;
    editor.selecionar(juntos);
    const originais = originaisDe(juntos);
    if (originais.length === 0) return;
    const principal = envelope(originais.map(([, c]) => c));
    const guia = apoio(juntos);
    const grupo = `arrastar-${++arrastes}`;
    acompanhar(ev, (dx, dy, mover) => {
      if (dx === 0 && dy === 0) return;
      // Alt solta das guias, para posicionar livremente.
      const ajuste = mover.altKey || !grudando ? { dx, dy, mostrar: SEM_GUIAS } : grudar(principal, dx, dy, guia, 6 * porPixel);
      setGuias(ajuste.mostrar);
      setMedida(`X ${arredondar(principal.x + ajuste.dx)}  Y ${arredondar(principal.y + ajuste.dy)} mm`);
      editor.mudarCaixas(Object.fromEntries(originais.map(([i, c]) => [i, { ...c, x: arredondar(c.x + ajuste.dx), y: arredondar(c.y + ajuste.dy) }])), grupo);
    });
  }

  function puxar(ev: EventoDePonteiro, alca: Alca) {
    ev.stopPropagation();
    ev.preventDefault();
    const originais = originaisDe(selecao);
    if (originais.length === 0) return;
    const [primeiroId, primeiro] = originais[0]!;
    const quadro = originais.length === 1 ? primeiro : envelope(originais.map(([, c]) => c));
    const travada = originais.length === 1 && Boolean(elementos.find((e) => e.id === primeiroId)?.travarProporcao);
    const guia = apoio(originais.map(([id]) => id));
    const grupo = `puxar-${++arrastes}`;
    acompanhar(ev, (dx, dy, mover) => {
      let nova = redimensionar(quadro, alca, dx, dy);
      // Shift inverte a trava de proporção do elemento.
      if (mover.shiftKey !== travada) nova = comProporcao(quadro, alca, nova);
      else if (grudando && !mover.altKey && !quadro.rotacao) {
        const ajuste = grudarBordas(nova, alca, guia, 6 * porPixel);
        setGuias(ajuste.mostrar);
        nova = redimensionar(quadro, alca, dx + ajuste.dx, dy + ajuste.dy);
      }
      setMedida(`${nova.largura} × ${nova.altura} mm`);
      editor.mudarCaixas(Object.fromEntries(originais.map(([id, c]) => [id, originais.length === 1 ? nova : escalar(c, quadro, nova)])), grupo);
    });
  }

  function girar(ev: EventoDePonteiro) {
    ev.stopPropagation();
    ev.preventDefault();
    const originais = originaisDe(selecao).filter(([id]) => id !== AREA);
    if (originais.length === 0) return;
    const quadro = originais.length === 1 ? originais[0]![1] : envelope(originais.map(([, c]) => c));
    const centro = { x: quadro.x + quadro.largura / 2, y: quadro.y + quadro.altura / 2 };
    const partida = anguloDoPonteiro(centro, paraMm(ev));
    const grupo = `girar-${++arrastes}`;
    acompanhar(ev, (_dx, _dy, mover) => {
      const angulo = anguloDoPonteiro(centro, paraMm(mover));
      const caixas = originais.length === 1 ? [[originais[0]![0], { ...quadro, rotacao: angulo }] as const] : originais.map(([id, c]) => [id, girarEmTorno(c, centro, angulo - partida)] as const);
      setMedida(`${originais.length === 1 ? angulo : (((angulo - partida) % 360) + 360) % 360}°`);
      editor.mudarCaixas(Object.fromEntries(caixas), grupo);
    });
  }

  function lacar(ev: EventoDePonteiro) {
    const inicio = paraMm(ev);
    const antes = ev.shiftKey ? selecao.filter((i) => i !== AREA) : [];
    editor.selecionar(antes);
    acompanhar(
      ev,
      (dx, dy) => {
        const caixa = { x: Math.min(inicio.x, inicio.x + dx), y: Math.min(inicio.y, inicio.y + dy), largura: Math.abs(dx), altura: Math.abs(dy) };
        setLaco(caixa);
        const dentro = elementos.filter((e) => !e.bloqueado && !e.oculto && cruzam(caixa, envelope([e]))).map((e) => e.id);
        editor.selecionar([...new Set([...antes, ...comOGrupo(elementos, dentro)])]);
      },
      () => setLaco(null),
    );
  }

  function criarCaixa(ev: EventoDePonteiro, qual: "texto" | "retangulo" | "circulo" | "poligono" | "estrela") {
    const inicio = paraMm(ev);
    const caixaAte = (dx: number, dy: number, quadrada: boolean): Caixa => {
      const [w, h] = quadrada ? [Math.sign(dx || 1) * Math.max(Math.abs(dx), Math.abs(dy)), Math.sign(dy || 1) * Math.max(Math.abs(dx), Math.abs(dy))] : [dx, dy];
      return { x: arredondar(Math.min(inicio.x, inicio.x + w)), y: arredondar(Math.min(inicio.y, inicio.y + h)), largura: arredondar(Math.abs(w)), altura: arredondar(Math.abs(h)) };
    };
    let caixa: Caixa | null = null;
    acompanhar(
      ev,
      (dx, dy, mover) => {
        caixa = caixaAte(dx, dy, mover.shiftKey);
        setRascunho({ caixa });
        setMedida(`${caixa.largura} × ${caixa.altura} mm`);
      },
      () => {
        setRascunho(null);
        const arrastou = caixa && (caixa as Caixa).largura >= 3 && (caixa as Caixa).altura >= 3;
        editor.adicionar(qual, { caixa: arrastou ? caixa! : { x: arredondar(inicio.x), y: arredondar(inicio.y) } });
        editor.setFerramenta("selecionar");
      },
    );
  }

  function criarLinha(ev: EventoDePonteiro, qual: "linha" | "seta") {
    const inicio = paraMm(ev);
    let fim = inicio;
    acompanhar(
      ev,
      (dx, dy, mover) => {
        let [x, y] = [dx, dy];
        if (mover.shiftKey) {
          const angulo = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          const comprimento = Math.hypot(dx, dy);
          [x, y] = [Math.cos(angulo) * comprimento, Math.sin(angulo) * comprimento];
        }
        fim = { x: inicio.x + x, y: inicio.y + y };
        setRascunho({ pontos: [[inicio.x, inicio.y], [fim.x, fim.y]] });
        setMedida(`${arredondar(Math.hypot(x, y))} mm`);
      },
      () => {
        setRascunho(null);
        const comprimento = Math.hypot(fim.x - inicio.x, fim.y - inicio.y);
        const caixa =
          comprimento < 3
            ? { x: arredondar(inicio.x), y: arredondar(inicio.y - 2) }
            : {
                x: arredondar((inicio.x + fim.x) / 2 - comprimento / 2),
                y: arredondar((inicio.y + fim.y) / 2 - 2),
                largura: arredondar(comprimento),
                altura: 4,
                rotacao: ((Math.round((Math.atan2(fim.y - inicio.y, fim.x - inicio.x) * 180) / Math.PI) % 360) + 360) % 360,
              };
        editor.adicionar(qual, { caixa });
        editor.setFerramenta("selecionar");
      },
    );
  }

  function riscar(ev: EventoDePonteiro) {
    const inicio = paraMm(ev);
    const pontos: Ponto[] = [[inicio.x, inicio.y]];
    acompanhar(
      ev,
      (_dx, _dy, mover) => {
        const p = paraMm(mover);
        pontos.push([p.x, p.y]);
        setRascunho({ pontos: [...pontos] });
      },
      () => {
        setRascunho(null);
        if (pontos.length < 2) return;
        const { pontos: internos, ...caixa } = caixaDosPontos(simplificar(pontos, 0.3));
        editor.adicionar("desenho", { caixa, extra: { pontos: internos, curvo: true } });
      },
    );
  }

  /** Encerra o traçado da caneta; devolve falso se não havia um. */
  const terminarDesenho = useCallback(
    (cancelar: boolean, fechado = false) => {
      if (ferramenta !== "caneta" || !rascunho?.pontos?.length) return false;
      setRascunho(null);
      // O duplo clique deixa dois pontos no mesmo lugar: fica um só.
      const pontos = rascunho.pontos.filter((p, i, todos) => i === 0 || Math.hypot(p[0] - todos[i - 1]![0], p[1] - todos[i - 1]![1]) > 0.5);
      if (!cancelar && pontos.length > 1) {
        const { pontos: internos, ...caixa } = caixaDosPontos(pontos);
        editor.adicionar("desenho", { caixa, extra: { pontos: internos, fechado: fechado || undefined, fundo: fechado ? "destaque-suave" : undefined } });
        editor.setFerramenta("selecionar");
      }
      return true;
    },
    [editor, ferramenta, rascunho],
  );

  function pontoDaCaneta(ev: EventoDePonteiro) {
    const p = paraMm(ev);
    const pontos = rascunho?.pontos ?? [];
    const primeiro = pontos[0];
    if (primeiro && pontos.length > 2 && Math.hypot(p.x - primeiro[0], p.y - primeiro[1]) < 8 * porPixel) {
      terminarDesenho(false, true);
      return;
    }
    setRascunho({ pontos: [...pontos, [p.x, p.y]] });
  }

  /** Clique fora dos elementos (ou sobre um deles, com uma ferramenta de desenho). */
  function naFolha(ev: EventoDePonteiro) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    if (ferramenta === "selecionar") lacar(ev);
    else if (ferramenta === "linha" || ferramenta === "seta") criarLinha(ev, ferramenta);
    else if (ferramenta === "lapis") riscar(ev);
    else if (ferramenta === "caneta") pontoDaCaneta(ev);
    else if (ferramenta !== "mao") criarCaixa(ev, ferramenta);
  }

  return { guias, medida, laco, rascunho, arrastar, puxar, girar, naFolha, terminarDesenho };
}

export type Gestos = ReturnType<typeof useGestos>;

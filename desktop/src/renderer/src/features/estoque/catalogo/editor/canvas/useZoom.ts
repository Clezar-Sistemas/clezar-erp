import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Pixels de tela por mm a 100%: o zoom muda só a visão, nunca as medidas do modelo. */
export const PX_POR_MM = 96 / 25.4;

const MINIMO = 0.1;
const MAXIMO = 8;
const FOLGA = 40;

const limitar = (z: number) => Math.min(MAXIMO, Math.max(MINIMO, z));

/** Aproximar, afastar e arrastar a área de trabalho. `x` e `y` são o canto da folha dentro da área, em pixels. */
export function useZoom(largura: number, altura: number, chave: string) {
  const area = useRef<HTMLDivElement>(null);
  const [visao, setVisao] = useState({ zoom: 0.75, x: FOLGA, y: FOLGA });
  /** Enquanto verdadeiro, a folha continua ajustada quando a janela ou os painéis mudam de tamanho. */
  const ajustado = useRef(true);

  const centralizar = useCallback(
    (zoom: number) => {
      const el = area.current;
      if (!el?.clientWidth) return setVisao((v) => ({ ...v, zoom }));
      setVisao({ zoom, x: (el.clientWidth - largura * PX_POR_MM * zoom) / 2, y: Math.max(FOLGA / 2, (el.clientHeight - altura * PX_POR_MM * zoom) / 2) });
    },
    [largura, altura],
  );

  const ajustar = useCallback(() => {
    ajustado.current = true;
    const el = area.current;
    if (!el?.clientWidth) return;
    centralizar(limitar(Math.min((el.clientWidth - FOLGA * 2) / (largura * PX_POR_MM), (el.clientHeight - FOLGA * 2) / (altura * PX_POR_MM))));
  }, [centralizar, largura, altura]);

  /** Aproxima mantendo parado o ponto da tela (sem ele, o meio da área). */
  const aproximar = useCallback((fator: number, ponto?: { clientX: number; clientY: number }) => {
    ajustado.current = false;
    const el = area.current;
    const caixa = el?.getBoundingClientRect();
    const px = caixa && ponto ? ponto.clientX - caixa.left : (el?.clientWidth ?? 0) / 2;
    const py = caixa && ponto ? ponto.clientY - caixa.top : (el?.clientHeight ?? 0) / 2;
    setVisao((v) => {
      const zoom = limitar(v.zoom * fator);
      const razao = zoom / v.zoom;
      return { zoom, x: px - (px - v.x) * razao, y: py - (py - v.y) * razao };
    });
  }, []);

  const mover = useCallback((dx: number, dy: number) => {
    ajustado.current = false;
    setVisao((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  }, []);

  // Outra página ou o cartão: começa ajustado de novo.
  useLayoutEffect(() => ajustar(), [chave, ajustar]);

  useEffect(() => {
    const el = area.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(() => ajustado.current && ajustar());
    observador.observe(el);
    return () => observador.disconnect();
  }, [ajustar]);

  // A roda aproxima no ponto do mouse. Com Shift, ou no deslizar de dois dedos para o lado, ela arrasta a folha.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const rodar = (e: WheelEvent) => {
      e.preventDefault();
      const linha = e.deltaMode === 1 ? 16 : 1;
      const [dx, dy] = [e.deltaX * linha, e.deltaY * linha];
      if (e.ctrlKey || e.metaKey) aproximar(Math.exp(-dy * 0.01), e);
      else if (e.shiftKey) mover(-(dx || dy), 0);
      else if (dx !== 0) mover(-dx, -dy);
      else aproximar(Math.exp(-dy * 0.0015), e);
    };
    el.addEventListener("wheel", rodar, { passive: false });
    return () => el.removeEventListener("wheel", rodar);
  }, [aproximar, mover]);

  return { area, ...visao, aproximar, mover, ajustar, tamanhoReal: () => { ajustado.current = false; centralizar(1); } };
}

export type Zoom = ReturnType<typeof useZoom>;

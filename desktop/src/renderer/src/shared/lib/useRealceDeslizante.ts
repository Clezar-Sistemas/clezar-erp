import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/** Mede o item ativo de uma pílula para o realce deslizar até ele. `registrar(id)` vai no `ref` de cada item. */
export function useRealceDeslizante(ativoId: string, quantidade: number) {
  const itens = useRef(new Map<string, HTMLElement>());
  const [estilo, setEstilo] = useState<CSSProperties>({ width: 0, height: 0 });

  const registrar = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) itens.current.set(id, el);
      else itens.current.delete(id);
    },
    [],
  );

  useLayoutEffect(() => {
    const item = itens.current.get(ativoId);
    if (!item) return;
    const medir = () => setEstilo({ translate: `${item.offsetLeft}px ${item.offsetTop}px`, width: item.offsetWidth, height: item.offsetHeight });
    medir();
    // Janela redimensionada ou tela que estava escondida: mede de novo.
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(item);
    return () => observador.disconnect();
  }, [ativoId, quantidade]);

  return { registrar, estilo };
}

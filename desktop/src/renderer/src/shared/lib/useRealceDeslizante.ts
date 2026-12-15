import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/** Mede o item ativo de uma pílula para o realce deslizar até ele. `registrar(id)` vai no `ref` de cada item. */
export function useRealceDeslizante(ativoId: string, quantidade: number) {
  const itens = useRef(new Map<string, HTMLElement>());
  const [medido, setEstilo] = useState<CSSProperties>({ width: 0, height: 0 });
  // A primeira medida põe o realce no lugar sem deslizar: sem isso ele nasce no canto esquerdo e anda até a opção, e com a tela ocupada (carregando a lista) só chega depois.
  const [animar, setAnimar] = useState(false);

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
    const quadro = requestAnimationFrame(() => setAnimar(true));
    // Janela redimensionada ou tela que estava escondida: mede de novo.
    if (typeof ResizeObserver === "undefined") return () => cancelAnimationFrame(quadro);
    const observador = new ResizeObserver(medir);
    observador.observe(item);
    return () => {
      cancelAnimationFrame(quadro);
      observador.disconnect();
    };
  }, [ativoId, quantidade]);

  const estilo: CSSProperties = animar ? medido : { ...medido, transitionDuration: "0s" };
  return { registrar, estilo };
}

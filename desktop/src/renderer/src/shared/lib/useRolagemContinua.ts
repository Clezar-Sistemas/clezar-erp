import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/** Quanto tempo sem rolar para a rolagem se acomodar na linha (ou coluna) mais próxima. */
const ESPERA_PARA_ASSENTAR = 140;
/** Um dente da roda do mouse passa disso; abaixo é o trackpad, que já manda o movimento aos poucos. */
const DENTE_DA_RODA = 60;

/**
 * Rolagem sem fim sobre um elemento que rola de verdade: o conteúdo tem `folga` itens a mais antes e depois dos visíveis, e a cada item
 * inteiro que passa `aoPassar` troca a janela e a posição volta o mesmo tanto, sem o olho perceber. Parada, assenta no item mais próximo.
 * Os itens que medem o passo levam `data-passo` (um por linha no eixo "y", um por coluna no "x"). No eixo "x", a roda comum também anda
 * para o lado se não há o que rolar para baixo. Arrastando a barra de rolagem, a janela só troca ao soltar. Devolve o `ref` do elemento.
 */
export function useRolagemContinua(eixo: "x" | "y", folga: number, aoPassar: (itens: number) => void) {
  const [elemento, setElemento] = useState<HTMLElement | null>(null);
  const passar = useRef(aoPassar);
  passar.current = aoPassar;

  useLayoutEffect(() => {
    if (!elemento) return;
    const el = elemento;
    const posicao = eixo === "x" ? "scrollLeft" : "scrollTop";
    const passo = () => {
      const [a, b] = el.querySelectorAll<HTMLElement>("[data-passo]");
      if (!a || !b) return 0;
      return eixo === "x" ? b.offsetLeft - a.offsetLeft : b.offsetTop - a.offsetTop;
    };
    const centrar = () => {
      el[posicao] = folga * passo();
    };
    let parada: number | undefined;
    let segurandoABarra = false;

    function assentar() {
      const tamanho = passo();
      const sobra = el[posicao] - folga * tamanho;
      if (!tamanho || Math.abs(sobra) < 1) return;
      const destino = folga * tamanho + (Math.abs(sobra) >= tamanho / 2 ? Math.sign(sobra) * tamanho : 0);
      el.scrollTo({ [eixo === "x" ? "left" : "top"]: destino, behavior: "smooth" });
    }
    function aoRolar() {
      window.clearTimeout(parada);
      // Com a barra na mão, o navegador reimpõe a posição do ponteiro: acertá-la agora faria a janela correr sozinha.
      if (segurandoABarra) return;
      const tamanho = passo();
      if (!tamanho) return;
      const atual = el[posicao];
      const sobra = atual - folga * tamanho;
      // O pixel a mais cobre a posição quebrada que a rolagem suave deixa.
      const andados = Math.trunc((sobra + Math.sign(sobra)) / tamanho);
      if (andados !== 0) {
        // A janela troca antes de acertar a posição, no mesmo quadro: sem isto a tela pisca.
        flushSync(() => passar.current(andados));
        el[posicao] = atual - andados * tamanho;
      }
      parada = window.setTimeout(assentar, ESPERA_PARA_ASSENTAR);
    }
    function aoGirarARoda(e: WheelEvent) {
      if (eixo !== "x" || Math.abs(e.deltaX) > Math.abs(e.deltaY) || el.scrollHeight > el.clientHeight) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaY, behavior: Math.abs(e.deltaY) >= DENTE_DA_RODA ? "smooth" : "auto" });
    }

    // A barra fica fora da área útil do elemento (à direita ou embaixo dela).
    function aoApertar(e: PointerEvent) {
      segurandoABarra = e.target === el && (e.offsetX >= el.clientWidth || e.offsetY >= el.clientHeight);
    }
    function aoSoltar() {
      if (!segurandoABarra) return;
      segurandoABarra = false;
      aoRolar();
    }

    centrar();
    el.addEventListener("pointerdown", aoApertar);
    window.addEventListener("pointerup", aoSoltar);
    window.addEventListener("pointercancel", aoSoltar);
    el.addEventListener("scroll", aoRolar, { passive: true });
    el.addEventListener("wheel", aoGirarARoda, { passive: false });
    // Mudou o tamanho da janela, mudou o passo.
    const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(centrar);
    observador?.observe(el);
    return () => {
      window.clearTimeout(parada);
      observador?.disconnect();
      el.removeEventListener("scroll", aoRolar);
      el.removeEventListener("pointerdown", aoApertar);
      window.removeEventListener("pointerup", aoSoltar);
      window.removeEventListener("pointercancel", aoSoltar);
      el.removeEventListener("wheel", aoGirarARoda);
    };
  }, [elemento, eixo, folga]);

  return useCallback((no: HTMLElement | null) => setElemento(no), []);
}

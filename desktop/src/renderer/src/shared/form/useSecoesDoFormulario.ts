import { useCallback, useEffect, useRef, useState } from "react";
import type { SecaoRegistrada } from "./contexto";

/**
 * As seções de um formulário (cada `SecaoDoFormulario` se registra) e o atalho de navegação entre elas: guarda a lista,
 * destaca a seção que está no topo da tela e rola até a escolhida.
 */
export function useSecoesDoFormulario() {
  const [secoes, setSecoes] = useState<SecaoRegistrada[]>([]);
  const [secaoAtual, setSecaoAtual] = useState<string | null>(null);
  // Depois de clicar num atalho, a seção clicada fica marcada até a pessoa rolar por conta própria
  // (a rolagem suave passa por outras seções, e as últimas seções nem chegam ao topo da tela).
  const fixadaPeloClique = useRef(false);

  const registrarSecao = useCallback((secao: SecaoRegistrada) => {
    setSecoes((lista) =>
      lista.some((s) => s.id === secao.id)
        ? lista.map((s) => (s.id === secao.id ? secao : s))
        : [...lista, secao],
    );
    return () => setSecoes((lista) => lista.filter((s) => s.id !== secao.id));
  }, []);

  // Destaca no atalho a seção que está na parte de cima da tela.
  useEffect(() => {
    if (secoes.length < 2 || typeof IntersectionObserver === "undefined")
      return;
    const soltar = () => {
      fixadaPeloClique.current = false;
    };
    const eventos = ["wheel", "touchmove", "keydown"] as const;
    for (const e of eventos) window.addEventListener(e, soltar, { passive: true, capture: true });
    const visiveis = new Set<string>();
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas)
          e.isIntersecting
            ? visiveis.add(e.target.id)
            : visiveis.delete(e.target.id);
        const primeira = secoes.find((s) => visiveis.has(s.id));
        if (primeira && !fixadaPeloClique.current) setSecaoAtual(primeira.id);
      },
      { rootMargin: "-90px 0px -55% 0px" },
    );
    for (const s of secoes) {
      const el = document.getElementById(s.id);
      if (el) observador.observe(el);
    }
    return () => {
      observador.disconnect();
      for (const e of eventos) window.removeEventListener(e, soltar, { capture: true });
    };
  }, [secoes]);

  function irParaSecao(id: string) {
    fixadaPeloClique.current = true;
    setSecaoAtual(id);
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return { secoes, secaoAtual, registrarSecao, irParaSecao };
}

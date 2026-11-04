import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ControleDeSecoes, SecaoRegistrada } from "./contexto";

/** Folga, em px, para a rolagem "chegar ao fim" mesmo com arredondamento de tela. */
const FOLGA = 4;

/** A seção passa a valer um pouco antes de encostar na barra fixa: quando já se lê o título dela, ela é a atual. */
const FOLGA_DO_TOPO = 40;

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
  // Quais seções estão abertas. De início, só a primeira ("Dados"); as outras abrem pela seta ou pela aba do topo.
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(new Set());
  const jaTemSecao = useRef(false);

  const registrarSecao = useCallback((secao: SecaoRegistrada) => {
    // A primeira a se registrar (a de cima) é a que começa aberta.
    if (!jaTemSecao.current) {
      jaTemSecao.current = true;
      setAbertas((a) => new Set(a).add(secao.id));
    }
    setSecoes((lista) =>
      lista.some((s) => s.id === secao.id)
        ? lista.map((s) => (s.id === secao.id ? secao : s))
        : [...lista, secao],
    );
    return () => {
      setSecoes((lista) => {
        const resto = lista.filter((s) => s.id !== secao.id);
        if (resto.length === 0) jaTemSecao.current = false;
        return resto;
      });
    };
  }, []);

  const alternar = useCallback((id: string) => {
    setAbertas((a) => {
      const proxima = new Set(a);
      if (!proxima.delete(id)) proxima.add(id);
      return proxima;
    });
  }, []);

  const abrir = useCallback((ids: string[]) => {
    setAbertas((a) => (ids.every((id) => a.has(id)) ? a : new Set([...a, ...ids])));
  }, []);

  const controle: ControleDeSecoes = useMemo(() => ({ registrar: registrarSecao, estaAberta: (id) => abertas.has(id), alternar }), [registrarSecao, abertas, alternar]);

  // Destaca no atalho a seção em que a pessoa está, conforme rola a área do formulário.
  useEffect(() => {
    if (secoes.length < 2) return;
    const area = areaDeRolagem(document.getElementById(secoes[0]!.id));
    if (!area) return;

    const atualizar = () => {
      if (fixadaPeloClique.current) return;
      const margem = margemDeRolagem(document.getElementById(secoes[0]!.id));
      const topoDaArea = area.getBoundingClientRect().top;
      const topos = secoes.map((s) => ({ id: s.id, topo: (document.getElementById(s.id)?.getBoundingClientRect().top ?? 0) - topoDaArea }));
      const naoCabe = area.scrollHeight > area.clientHeight + FOLGA;
      setSecaoAtual(secaoEmDestaque(topos, margem + FOLGA_DO_TOPO, naoCabe && area.scrollTop + area.clientHeight >= area.scrollHeight - FOLGA));
    };
    const soltar = () => {
      fixadaPeloClique.current = false;
    };
    const eventos = ["wheel", "touchmove", "keydown"] as const;
    for (const e of eventos) window.addEventListener(e, soltar, { passive: true, capture: true });
    area.addEventListener("scroll", atualizar, { passive: true });
    // A janela ou o conteúdo mudando de tamanho também muda quem está em destaque (e se chegou ao fim).
    const medidor = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(atualizar);
    medidor?.observe(area);
    atualizar();
    return () => {
      area.removeEventListener("scroll", atualizar);
      medidor?.disconnect();
      for (const e of eventos) window.removeEventListener(e, soltar, { capture: true });
    };
  }, [secoes]);

  /** Vai até a seção e, se estava recolhida, abre. A rolagem espera a seção abrir, senão pararia no lugar errado. */
  function irParaSecao(id: string) {
    fixadaPeloClique.current = true;
    setSecaoAtual(id);
    abrir([id]);
    requestAnimationFrame(() => {
      const secao = document.getElementById(id);
      if (secao) rolarAte(secao);
    });
  }

  /**
   * Abre as seções que têm campo com erro (um recolhido com erro ficaria invisível: a pessoa clicaria em salvar sem saber por quê).
   * Chamado depois que a tela mostrou os erros, porque é nela que os campos aparecem marcados.
   */
  function abrirSecoesComErro() {
    const ids = [...document.querySelectorAll<HTMLElement>("section[data-secao] [aria-invalid='true']")]
      .map((campo) => campo.closest("section[data-secao]")?.id)
      .filter((id): id is string => Boolean(id));
    if (ids.length > 0) abrir([...new Set(ids)]);
  }

  // Até a rolagem dizer outra (e sempre, com uma seção só, em que ninguém observa), a atual é a primeira: o atalho nunca fica sem destaque.
  const atual = secoes.some((s) => s.id === secaoAtual) ? secaoAtual : (secoes[0]?.id ?? null);

  return { secoes, secaoAtual: atual, controle, irParaSecao, abrirSecoesComErro };
}

/**
 * Qual seção está em destaque: a última cujo topo já passou do limite (logo abaixo da barra fixa). Se a rolagem chegou ao fim,
 * é a última de todas: ela nunca encostaria no topo quando é curta (Observações, depois de Endereço ainda em tela).
 * `topos` são as posições das seções em relação ao topo da área, na ordem do formulário.
 */
export function secaoEmDestaque(topos: { id: string; topo: number }[], limite: number, noFim: boolean): string {
  if (noFim) return topos[topos.length - 1]!.id;
  let atual = topos[0]!.id;
  for (const s of topos) if (s.topo <= limite) atual = s.id;
  return atual;
}

/** A margem de rolagem da seção (a altura da barra fixa do topo). */
function margemDeRolagem(secao: HTMLElement | null): number {
  return secao ? Number.parseFloat(getComputedStyle(secao).scrollMarginTop) || 0 : 0;
}

/** A área rolável mais próxima (a que tem barra de rolagem de verdade). */
function areaDeRolagem(elemento: HTMLElement | null): HTMLElement | null {
  for (let pai = elemento?.parentElement ?? null; pai; pai = pai.parentElement) {
    const { overflowY } = getComputedStyle(pai);
    if (overflowY === "auto" || overflowY === "scroll") return pai;
  }
  return null;
}

/**
 * Rola só a área do formulário até a seção, deixando de fora a barra fixa do topo (a margem de rolagem da seção). Não usa
 * `scrollIntoView`: ele rola também as áreas `overflow: hidden` de fora (o miolo do app), e a tela inteira sai do lugar.
 */
function rolarAte(secao: HTMLElement) {
  const area = areaDeRolagem(secao);
  if (!area) return;
  const margem = margemDeRolagem(secao);
  const topo = secao.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop - margem;
  area.scrollTo?.({ top: Math.max(0, topo), behavior: "smooth" });
}

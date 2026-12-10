import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";

/** A área de conteúdo da aba à vista (entre o topo e a barra lateral); nulo fora da área logada. */
const areaDaTela = () => document.querySelector<HTMLElement>("[data-anfitriao-de-tela][data-ativa='true']");

/** Há um diálogo modal aberto? Uma tela por baixo dele ficaria escondida e sem clique. */
function haModalAberto(): boolean {
  try {
    return document.querySelector("dialog:modal") !== null;
  } catch {
    return false;
  }
}

/** Classes de um <dialog> que ocupa a tela toda (a `tela` tira o canto arredondado dos diálogos, em global.css). */
export const CLASSE_DE_TELA_CHEIA = "tela absolute inset-0 z-30 m-0 h-full max-h-none w-full max-w-none border-0 p-0 open:flex open:flex-col";

/**
 * Abre um <dialog> como tela: dentro da área da aba, com o topo e a barra lateral à vista e em uso, e preso à aba (trocar de aba o
 * esconde sem perder nada). Sem área de aba, ou por cima de um diálogo modal, abre como modal na janela inteira.
 */
export function useTelaCheia(ref: RefObject<HTMLDialogElement | null>, aberto: boolean, aoFechar: () => void) {
  // Escolhida uma vez a cada abertura: mudar o destino remontaria o conteúdo e perderia o que se digitou.
  const escolhido = useRef<{ area: HTMLElement | null } | null>(null);
  if (!aberto) escolhido.current = null;
  else escolhido.current ??= { area: haModalAberto() ? null : areaDaTela() };
  const area = escolhido.current?.area ?? null;
  const [, redesenhar] = useState(0);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (!aberto) {
      if (dialogo.open) dialogo.close();
      return;
    }
    if (!dialogo.open) {
      if (area) dialogo.show();
      else dialogo.showModal();
      (dialogo.querySelector<HTMLElement>("[data-foco-inicial]") ?? (area ? dialogo : null))?.focus();
      redesenhar((n) => n + 1);
    }
    if (!area) return;
    // O que está por baixo sai do Tab e dos leitores de tela; só o que foi marcado aqui volta depois.
    const cobertos = [...area.children].filter((irmao) => irmao !== dialogo && !irmao.hasAttribute("inert"));
    cobertos.forEach((irmao) => irmao.setAttribute("inert", ""));
    return () => cobertos.forEach((irmao) => irmao.removeAttribute("inert"));
  }, [ref, aberto, area]);

  /** Sem ser modal, o Esc não chega como "cancel". O de um diálogo aberto por cima (outro lugar do DOM) não conta. */
  function aoTeclar(e: KeyboardEvent<HTMLDialogElement>) {
    if (!area || e.key !== "Escape" || e.defaultPrevented || !e.currentTarget.contains(e.target as Node)) return;
    e.preventDefault();
    aoFechar();
  }

  return { destino: area ?? document.body, aoTeclar };
}

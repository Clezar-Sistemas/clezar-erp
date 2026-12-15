import { useEffect, useState } from "react";

export type PreferenciaDeTema = "sistema" | "claro" | "escuro";
export type TemaEfetivo = "claro" | "escuro";

const CHAVE = "clezar.tema";

export function temaEfetivo(preferencia: PreferenciaDeTema, sistemaEscuro: boolean): TemaEfetivo {
  if (preferencia === "sistema") return sistemaEscuro ? "escuro" : "claro";
  return preferencia;
}

function lerPreferencia(): PreferenciaDeTema {
  try {
    const valor = localStorage.getItem(CHAVE);
    return valor === "claro" || valor === "escuro" ? valor : "sistema";
  } catch {
    return "sistema";
  }
}

/**
 * Aplica o tema. Quando é uma troca (não a primeira aplicação, ao abrir o app), a tela toda faz um fade curto entre a imagem
 * antiga e a nova (View Transitions): é uma foto da tela, então nada pisca por camada, cabeçalho preso ou sombra.
 */
export function aplicarTema(tema: TemaEfetivo): void {
  const raiz = document.documentElement;
  const trocando = raiz.dataset["tema"] !== undefined && raiz.dataset["tema"] !== tema;
  const aplicar = () => {
    raiz.dataset["tema"] = tema;
    raiz.style.colorScheme = tema === "escuro" ? "dark" : "light";
    // Os botões da janela no Windows são desenhados pelo sistema: o processo principal troca a cor deles.
    void window.clezar?.janela?.tema(tema);
  };
  const semMovimento = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (trocando && !semMovimento && typeof document.startViewTransition === "function") {
    document.startViewTransition(aplicar);
    return;
  }
  aplicar();
}

/** Preferência do usuário (sistema, claro ou escuro), guardada neste computador. */
export function useTema() {
  const [preferencia, setPreferencia] = useState<PreferenciaDeTema>(lerPreferencia);

  useEffect(() => {
    const consulta = window.matchMedia("(prefers-color-scheme: dark)");
    const atualizar = () => aplicarTema(temaEfetivo(preferencia, consulta.matches));
    atualizar();
    consulta.addEventListener("change", atualizar);
    return () => consulta.removeEventListener("change", atualizar);
  }, [preferencia]);

  function escolher(nova: PreferenciaDeTema) {
    try {
      localStorage.setItem(CHAVE, nova);
    } catch {
      // sem armazenamento: vale só nesta sessão
    }
    setPreferencia(nova);
  }

  return { preferencia, escolher };
}

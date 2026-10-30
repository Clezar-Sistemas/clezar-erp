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

export function aplicarTema(tema: TemaEfetivo): void {
  document.documentElement.dataset["tema"] = tema;
  document.documentElement.style.colorScheme = tema === "escuro" ? "dark" : "light";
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

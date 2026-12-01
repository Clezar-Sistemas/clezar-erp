import { useState } from "react";

const CHAVE = "clezar.barra-expandida";

/** Se a barra lateral mostra os nomes (expandida) ou só os ícones. A escolha fica neste computador; nasce recolhida. */
export function useBarraExpandida() {
  const [expandida, setExpandida] = useState(() => {
    try {
      return localStorage.getItem(CHAVE) === "sim";
    } catch {
      return false;
    }
  });

  function alternar() {
    try {
      localStorage.setItem(CHAVE, expandida ? "nao" : "sim");
    } catch {
      // sem armazenamento: vale só nesta sessão
    }
    setExpandida(!expandida);
  }

  return { expandida, alternar };
}

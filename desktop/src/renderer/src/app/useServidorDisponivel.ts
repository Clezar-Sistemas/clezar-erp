import { useEffect, useState } from "react";

/** De quanto em quanto tempo se pergunta se o servidor já subiu. */
export const INTERVALO_DA_CHECAGEM_MS = 1_500;

/**
 * Espera o servidor responder. `ativo` liga a espera (só enquanto não há sessão); `servidor` zera quando o endereço muda.
 * Depois de responder uma vez, não pergunta mais: se ele cair no meio do uso, as chamadas é que avisam.
 */
export function useServidorDisponivel(servidor: string | null, ativo: boolean): boolean {
  const [disponivel, setDisponivel] = useState<string | null>(null);

  useEffect(() => {
    if (!ativo || !servidor || disponivel === servidor) return;
    let vivo = true;
    let tempo: ReturnType<typeof setTimeout>;
    const checar = async () => {
      const ok = await window.clezar.servidor.disponivel().catch(() => false);
      if (!vivo) return;
      if (ok) setDisponivel(servidor);
      else tempo = setTimeout(() => void checar(), INTERVALO_DA_CHECAGEM_MS);
    };
    void checar();
    return () => {
      vivo = false;
      clearTimeout(tempo);
    };
  }, [servidor, ativo, disponivel]);

  return disponivel !== null && disponivel === servidor;
}

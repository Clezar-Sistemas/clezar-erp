import { useEffect, useRef, useState } from "react";

/**
 * Mantém um painel na tela enquanto a animação de saída roda. `montado` diz se desenha; `saindo` liga a classe da saída.
 * Sem animação (movimento reduzido já a encurta; ambiente sem `getAnimations`), desmonta na hora.
 */
export function useSaida<E extends HTMLElement>(aberto: boolean) {
  const painel = useRef<E>(null);
  const [montado, setMontado] = useState(aberto);
  if (aberto && !montado) setMontado(true);
  const saindo = montado && !aberto;

  useEffect(() => {
    if (!saindo) return;
    const animacoes = painel.current?.getAnimations?.() ?? [];
    if (animacoes.length === 0) {
      setMontado(false);
      return;
    }
    let vale = true;
    void Promise.allSettled(animacoes.map((a) => a.finished)).then(() => vale && setMontado(false));
    return () => {
      vale = false;
    };
  }, [saindo]);

  return { montado, saindo, painel };
}

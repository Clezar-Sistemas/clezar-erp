import { useEffect } from "react";

const ouvintes = new Map<string, Set<() => void>>();

/**
 * Avisa que os dados de um cadastro mudaram (criado, editado, inativado), para quem mostra a lista dele em outro lugar
 * (um seletor de grade na tela de produto, por exemplo) buscar de novo. `chave` é a raiz do cadastro ("estoque/grades").
 */
export function avisarMudanca(chave: string): void {
  for (const ouvinte of ouvintes.get(chave) ?? []) ouvinte();
}

/** Chama `aoMudar` sempre que alguém avisar que o cadastro `chave` mudou. Sem `chave`, não escuta nada. */
export function useAoMudar(chave: string | undefined, aoMudar: () => void): void {
  useEffect(() => {
    if (!chave) return;
    const conjunto = ouvintes.get(chave) ?? new Set();
    conjunto.add(aoMudar);
    ouvintes.set(chave, conjunto);
    return () => {
      conjunto.delete(aoMudar);
    };
  }, [chave, aoMudar]);
}

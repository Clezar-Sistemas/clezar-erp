import { useEffect } from "react";

const pendentes = new Map<string, string>();
const ouvintes = new Map<string, Set<() => void>>();

/**
 * Pede que a lista `chave` (a mesma do DataGrid, ex.: "vendas") busque por `texto`. Se ela ainda não está montada, o pedido
 * fica guardado até ela montar.
 */
export function pedirBusca(chave: string, texto: string): void {
  pendentes.set(chave, texto);
  for (const ouvinte of ouvintes.get(chave) ?? []) ouvinte();
}

/** Chama `aplicar` com a busca pedida para `chave`, ao montar e a cada novo pedido. Cada pedido é atendido uma vez. */
export function useBuscaPedida(chave: string, aplicar: (texto: string) => void): void {
  useEffect(() => {
    const atender = () => {
      const texto = pendentes.get(chave);
      if (texto === undefined) return;
      pendentes.delete(chave);
      aplicar(texto);
    };
    const conjunto = ouvintes.get(chave) ?? new Set();
    conjunto.add(atender);
    ouvintes.set(chave, conjunto);
    atender();
    return () => {
      conjunto.delete(atender);
    };
  }, [chave, aplicar]);
}

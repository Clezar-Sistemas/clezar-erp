import { useEffect, useRef } from "react";

const pendentes = new Map<string, string>();
const ouvintes = new Map<string, Set<(valor: string) => void>>();

/**
 * Deixa uma sugestão para uma tela que vai abrir (ou que já está aberta): "abra a Nova encomenda com esta previsão de entrega".
 * Se a tela já escuta, recebe na hora; senão a sugestão espera, e a tela a recebe ao abrir. Cada sugestão vale uma vez só.
 */
export function sugerir(chave: string, valor: string): void {
  const escutando = ouvintes.get(chave);
  if (escutando && escutando.size > 0) {
    for (const ouvinte of escutando) ouvinte(valor);
  } else {
    pendentes.set(chave, valor);
  }
}

/** Na tela que aceita a sugestão `chave`: recebe a que estiver esperando ao abrir e as que chegarem depois. */
export function useSugestao(chave: string, aplicar: (valor: string) => void): void {
  const ultima = useRef(aplicar);
  ultima.current = aplicar;
  useEffect(() => {
    const espera = pendentes.get(chave);
    if (espera !== undefined) {
      pendentes.delete(chave);
      ultima.current(espera);
    }
    const ouvinte = (valor: string) => ultima.current(valor);
    const conjunto = ouvintes.get(chave) ?? new Set();
    conjunto.add(ouvinte);
    ouvintes.set(chave, conjunto);
    return () => {
      conjunto.delete(ouvinte);
    };
  }, [chave]);
}

import { useEffect, useRef, useState } from "react";

/**
 * Busca de novo sempre que a `chave` muda, esperando `atraso` ms para juntar escolhas seguidas. O valor anterior continua
 * valendo enquanto o novo não chega (`carregando`), e resposta atrasada de uma escolha antiga é descartada.
 */
export function useCarga<T>(chave: string, carregar: () => Promise<T>, aoFalhar: (erro: unknown) => void, atraso = 0) {
  const [chegou, setChegou] = useState<{ chave: string; valor: T | null }>({ chave: "", valor: null });
  const funcoes = useRef({ carregar, aoFalhar });
  funcoes.current = { carregar, aoFalhar };

  useEffect(() => {
    let atual = true;
    const espera = setTimeout(() => {
      funcoes.current.carregar().then(
        (valor) => atual && setChegou({ chave, valor }),
        (erro: unknown) => {
          if (!atual) return;
          setChegou({ chave, valor: null });
          funcoes.current.aoFalhar(erro);
        },
      );
    }, atraso);
    return () => {
      atual = false;
      clearTimeout(espera);
    };
  }, [chave, atraso]);

  return { valor: chegou.valor, carregando: chegou.chave !== chave };
}

import { useCallback, useEffect, useRef, useState } from "react";
import { classificarFalha, type ErroDeTela } from "@/shared/lib/erros";
import { ordenarComAgrupamento, type PaginaGrid, type ParamsGrid } from "./logica";

/** Lance esta exceção em `carregar` quando já souber o que mostrar (por exemplo, a resposta HTTP classificada). */
export class ErroDeCarregamento extends Error {
  constructor(public readonly erro: ErroDeTela) {
    super(erro.titulo);
  }
}

/**
 * Pede a página ao servidor quando os parâmetros mudam (ou ao recarregar). Resposta de pedido antigo nunca
 * sobrescreve a do pedido atual: o pedido anterior é abortado.
 */
export function useCargaDaGrid<T>(carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<T>>, params: ParamsGrid, agrupar: string | null) {
  const [pagina, setPagina] = useState<PaginaGrid<T> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const carregarRef = useRef(carregar);
  carregarRef.current = carregar;

  useEffect(() => {
    const controle = new AbortController();
    setCarregando(true);
    setErro(null);
    carregarRef
      .current({ ...params, ordenar: ordenarComAgrupamento(params.ordenar, agrupar) }, controle.signal)
      .then((resultado) => {
        if (controle.signal.aborted) return;
        setPagina(resultado);
        setCarregando(false);
      })
      .catch((falha: unknown) => {
        if (controle.signal.aborted) return;
        setErro(falha instanceof ErroDeCarregamento ? falha.erro : classificarFalha(falha));
        setCarregando(false);
      });
    return () => controle.abort();
  }, [params, tentativa, agrupar]);

  const recarregar = useCallback(() => setTentativa((t) => t + 1), []);
  return { pagina, carregando, erro, recarregar };
}
